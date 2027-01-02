import { getCardById, getInstanceCardDef, getTrialById, loadRosterData } from '../src/engine/dataLoader';
import { assertCombatInvariants } from '../src/engine/invariants';
import {
  previewHandCardOutcome,
  previewEndTurnOutcome,
  previewEnemyIntent,
} from '../src/engine/preview';
import { dispatch } from '../src/engine/reducer';
import { canCutMistrialDeal } from '../src/engine/resolver';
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
const RUNS_PER_ARCH = 200;
const MAX_TURNS = 40;

type BotMode = 'GREEDY' | 'SMART';

interface RunReport {
  won: boolean;
  reachedAct2: boolean;
  unfinished: boolean;
  trialsWon: number;
  turns: number;
  diedAtTrial: number | null;
  relics: number;
  upgrades: number;
  sweatAtEnd: number;
  mistrialDeals: number;
  sanctionsTotal: number;
  deckSizeEnd: number;
  neutralPicks: number;
  draftChoices: number;
  judgeAtLoss: string | null;
  witnessAtLoss: string | null;
  traitAtLoss: string | null;
}

/* ───────────────────────────────────────────────────────────────────────────
 * GREEDY BOT (baseline: simple per-card heuristic, no intent or sequencing)
 * ─────────────────────────────────────────────────────────────────────────── */
function pickGreedyCardIndex(state: CombatState): number {
  let bestIdx = -1;
  let bestScore = -Infinity;

  state.hand.forEach((inst, idx) => {
    const card = getInstanceCardDef(roster, inst);
    const cost = getEffectiveCardCost(state, card, inst);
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
      if (card.type === 'PRECEDENT') score += state.turn <= 3 ? 55 : 22;
      if (fx.evidence && fx.evidence > 0) score += fx.evidence * 7;
      if (fx.jury && fx.jury > 0) score += fx.jury * 2.5;
      if (fx.juryPerSanction) score += fx.juryPerSanction * state.sanctionsCount * 2.5;
      const projectedBlock = Math.floor(
        (state.block + (fx.block ?? 0)) * (fx.multiplyBlock ?? 1),
      );
      if (fx.juryFromBlockRatio) {
        score += Math.floor(projectedBlock * fx.juryFromBlockRatio) * 2.5;
      }
      if (fx.witnessFromBlockRatio) {
        const wDmg = Math.min(state.witnessCredibility, Math.floor(projectedBlock * fx.witnessFromBlockRatio));
        score += wDmg * 2.1;
        if (wDmg >= state.witnessCredibility && !state.witnessBroken) score += 16;
        if (fx.cashOutBlock && state.sweat >= state.maxSweat * 0.65 && wDmg < state.witnessCredibility) {
          score -= 18;
        }
      }
      if (fx.multiplyBlock && fx.multiplyBlock > 1) {
        score += (projectedBlock - state.block - (fx.block ?? 0)) * (blockWeight + 0.4);
      }
      if (fx.retainAllBlock) score += 8;
      else if (fx.retainBlockCap) score += 4;
      if (fx.juryIfHasBlock && state.block > 0) score += fx.juryIfHasBlock * 2.5;
      if (fx.witnessIfHasBlock && state.block > 0) score += Math.abs(fx.witnessIfHasBlock) * 1.8;
      if (fx.juryIfBlockAtLeast && projectedBlock >= (fx.blockThreshold ?? 0)) {
        score += fx.juryIfBlockAtLeast * 2.5;
      }
      if (fx.juryIfWitnessCracked && state.witnessBroken) {
        score += fx.juryIfWitnessCracked * 2.5;
      }
      if (fx.blockIfDramaAtLeast && state.drama + (fx.drama ?? 0) >= (fx.dramaThreshold ?? 0)) {
        score += fx.blockIfDramaAtLeast * blockWeight;
      }
      if (fx.blockIfHoldingSanction && state.hand.some((c) => c.cardId.startsWith('snc_'))) {
        score += fx.blockIfHoldingSanction * blockWeight;
      }
      if (fx.block && fx.block > 0) score += fx.block * blockWeight;
      if (fx.blockFromDramaRatio) score += Math.floor(state.drama * fx.blockFromDramaRatio) * blockWeight;
      if (fx.juryFromDramaRatio) score += Math.floor(state.drama * fx.juryFromDramaRatio) * 2.5;
      if (fx.sweatCoolFromDramaRatio && state.sweat > 0) {
        score += Math.min(state.sweat, Math.floor(state.drama * fx.sweatCoolFromDramaRatio)) * 3;
      }
      if (fx.refundEnergyAtTotalCircus && state.drama === 100) score += 28;
      if (fx.witness && fx.witness < 0 && !state.witnessBroken) {
        const wDmg = Math.min(state.witnessCredibility, Math.abs(fx.witness));
        score += wDmg * 2.0;
        if (wDmg >= state.witnessCredibility) score += 20;
      }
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

function pickGreedyDraftCard(archetype: Archetype, offer: string[]): string {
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

/* ───────────────────────────────────────────────────────────────────────────
 * SMART BOT (intent/lethal-aware, sequencing, Judge/Crack-aware, Neutral-aware)
 * ─────────────────────────────────────────────────────────────────────────── */
function getIncomingSweatNow(state: CombatState): {
  unblocked: number;
  baseSweat: number;
  finesSting: number;
  totalRisk: number;
  isLethal: boolean;
} {
  const intents = state.witnessIntents.length > 0
    ? state.witnessIntents
    : getTrialById(roster, state.trialId).intents;
  const intent = intents[state.intentIndex % intents.length];
  const preview = intent ? previewEnemyIntent(state, intent) : null;
  const endTurn = previewEndTurnOutcome(state, roster);
  return {
    unblocked: preview?.unblocked ?? 0,
    baseSweat: preview?.baseSweat ?? 0,
    finesSting: endTurn.finesSweat,
    totalRisk: endTurn.incomingSweat,
    isLethal: endTurn.isLethal,
  };
}

function pickSmartCardIndex(state: CombatState): number {
  const risk = getIncomingSweatNow(state);
  const remainingJury = Math.max(0, state.targetJuryScore - state.juryScore);
  const remainingSweat = Math.max(0, state.maxSweat - state.sweat);
  const isChaos = state.archetype === 'CHAOS_GREMLIN';
  const hasFoldedNote = state.relicIds.includes('rel_16');
  const hasSuit = state.relicIds.includes('rel_02');

  const playable = state.hand
    .map((inst, idx) => {
      const card = getInstanceCardDef(roster, inst);
      const cost = getEffectiveCardCost(state, card, inst);
      const preview = previewHandCardOutcome(state, card, idx, roster);
      return { inst, idx, card, cost, preview };
    })
    .filter((entry) => entry.cost <= state.energy);

  if (playable.length === 0) return -1;

  // 1. Immediate Victory-First lethal check!
  const lethalWin = playable
    .filter((e) => e.preview.repeat
      ? e.preview.repeat.phase === 'VICTORY'
      : e.preview.finalJury >= remainingJury)
    .sort((a, b) => b.preview.finalJury - a.preview.finalJury)[0];
  if (lethalWin) return lethalWin.idx;

  const hasAffordableEvidenceSetup = playable.some(
    (e) => (e.card.effects.evidence ?? 0) > 0 && !('isGotchaPayoff' in e.card && e.card.isGotchaPayoff),
  );
  const hasAffordableBlockCard = playable.some(
    (e) => (e.card.effects.block ?? 0) > 0 && !e.card.effects.juryFromBlockRatio,
  );
  const hasStonewallStareInHand = playable.some((e) => (e.card.effects.juryFromBlockRatio ?? 0) > 0);
  const hasAffordableGotcha = playable.some(
    (e) => 'isGotchaPayoff' in e.card && e.card.isGotchaPayoff === true,
  );

  let bestIdx = -1;
  let bestScore = -Infinity;

  for (const e of playable) {
    const { card, cost, preview } = e;
    const fx = card.effects;
    if (preview.repeat?.phase === 'DEFEAT') continue;
    let score = 0;

    // Contempt Fine (SANCTION): play if it saves meaningful Sweat (especially near lethal / CIRCUS)
    if (card.type === 'SANCTION') {
      const playSweat = Math.max(0, fx.sweat ?? 0);
      const unplayedBase = fx.unplayedEndOfTurnSweat ?? 0;
      const unplayedSting = state.drama === 100 ? Math.ceil(unplayedBase * 1.5) : unplayedBase;
      const netSaved = unplayedSting - playSweat;
      if (state.sweat + playSweat >= state.maxSweat && !risk.isLethal) {
        score = -100; // never self-KO!
      } else if (cost === 0) {
        score = 85; // Bailiff's Donut free 0E +8 Jury!
      } else {
        score = risk.isLethal ? 38 + netSaved * 8 : 16 + netSaved * 6 + (state.sweat >= state.maxSweat * 0.5 ? 10 : 0);
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = e.idx;
      }
      continue;
    }

    // Avoid self-KO cards when not winning this turn
    const sweatCost = Math.max(0, preview.repeat?.sweat ?? fx.sweat ?? 0);
    if (sweatCost > 0 && state.sweat + sweatCost >= state.maxSweat) {
      continue;
    }

    const energyNet =
      (fx.energy ?? 0) +
      (preview.willTriggerGotcha ? (fx.refundEnergyOnGotcha ?? 0) : 0) +
      (state.drama === 100 ? (fx.refundEnergyAtTotalCircus ?? 0) : 0) +
      (state.sanctionsCount > 0 ? (fx.refundEnergyIfSanctioned ?? 0) : 0) -
      cost;

    // Effective useful block (stops over-valuing past incoming damage unless Folded Note / Stare)
    const dramaBlock = fx.blockFromDramaRatio ? Math.floor(state.drama * fx.blockFromDramaRatio) : 0;
    const blockGained = preview.repeat
      ? Math.max(0, preview.repeat.block)
      : fx.cashOutBlock
        ? 0
        : Math.max(0, preview.finalBlock > 0 ? preview.finalBlock : (fx.block ?? 0) + dramaBlock +
            Math.max(0, fx.blockPerSanction ?? 0) * state.sanctionsCount);
    const neededBlock = Math.max(0, risk.unblocked);
    const usefulBlock = Math.min(blockGained, neededBlock);
    const excessBlock = Math.max(0, blockGained - neededBlock);
    const blockUrgency = risk.isLethal ? 7.5 : remainingSweat <= 16 ? 4.8 : remainingSweat <= 26 ? 3.2 : 2.1;

    if (blockGained > 0) {
      score += usefulBlock * blockUrgency;
      if (hasStonewallStareInHand && !fx.juryFromBlockRatio) {
        score += blockGained * 3.1 + 14; // sequence Block BEFORE Stonewall Stare!
      } else if (state.archetype === 'STONEWALL' && excessBlock > 0) {
        score += excessBlock * 0.9; // Stonewall turns spare Block into Jury later!
      } else if (hasFoldedNote && excessBlock > 0) {
        score += Math.min(6, excessBlock) * 1.1;
      } else if (hasSuit && state.block > 0) {
        score += 5;
      } else {
        score += excessBlock * 0.15;
      }
    }

    // Exact jury gain from preview (includes Drama, Snooze T3, Judge Rush, Jury Profile, GOTCHA!)
    const juryUrgency = remainingJury <= 24 ? 3.8 : remainingJury <= 45 ? 3.0 : 2.6;
    score += (preview.repeat?.jury ?? preview.finalJury) * juryUrgency;

    // Witness Crack halves incoming Sweat + grants +10/+15 Jury!
    if (preview.willCrackWitness) {
      const savedByCrack = risk.unblocked > 0 ? Math.floor(risk.unblocked * 0.5) * blockUrgency : 0;
      score += 36 + savedByCrack;
    } else if (fx.witness && fx.witness < 0) {
      score += Math.abs(fx.witness) * (state.witnessCredibility <= 14 ? 2.8 : 1.7);
    }

    // Evidence & GOTCHA! sequencing
    if ((fx.evidence ?? 0) > 0 && !('isGotchaPayoff' in card && card.isGotchaPayoff)) {
      const evValue = hasAffordableGotcha ? 7.5 : 5.0;
      score += (fx.evidence ?? 0) * evValue;
      if (hasAffordableGotcha && state.evidenceStacks < 3) {
        score += 14; // sequence Evidence setup BEFORE GOTCHA!
      }
    }
    if ('isGotchaPayoff' in card && card.isGotchaPayoff) {
      if (!preview.willTriggerGotcha) {
        // Don't waste a 2E GOTCHA without Evidence unless near lethal/win
        score -= 18;
      } else if (hasAffordableEvidenceSetup && state.energy >= cost + 1 && state.evidenceStacks < 3) {
        // Wait until Evidence setup is played first!
        score -= 22;
      } else {
        score += 12 + state.evidenceStacks * 2;
      }
    }

    // Stonewall Stare & Cash-Out Block sequencing
    const hasAffordableNonCashoutStare = playable.some(
      (other) =>
        other.idx !== e.idx &&
        (other.card.effects.juryFromBlockRatio ?? 0) > 0 &&
        !other.card.effects.cashOutBlock &&
        other.cost <= state.energy - cost,
    );
    if (fx.juryFromBlockRatio && hasAffordableBlockCard && state.energy >= cost + 1 && state.block < 10) {
      score -= 28;
    }
    if (fx.cashOutBlock) {
      const totalBlockUsed = state.block + (fx.block ?? 0);
      if (totalBlockUsed <= 0) {
        score -= 40;
      } else {
        if (hasAffordableNonCashoutStare) {
          score -= 35; // always fire Stonewall Stare BEFORE cashing out Block!
        }
        // Estimate remaining Block we can still play AFTER cashing out (e.g. 0E Snap Objection)
        const followUpBlock = playable
          .filter((other) => other.idx !== e.idx && !other.card.effects.cashOutBlock && other.cost <= state.energy - cost)
          .reduce((best, other) => Math.max(best, other.card.effects.block ?? 0), 0);
        const effEnemySweat = preview.willCrackWitness ? Math.floor(risk.baseSweat * 0.5) : risk.baseSweat;
        const exposedSweat = Math.max(0, effEnemySweat - followUpBlock);
        const alreadyExposed = risk.unblocked;
        const extraSweatTaken = Math.max(0, exposedSweat - alreadyExposed);
        if (state.sweat + exposedSweat + risk.finesSting >= state.maxSweat && preview.finalJury < remainingJury) {
          continue; // don't suicide by dropping Block to 0 when not winning!
        }
        score -= extraSweatTaken * blockUrgency;
        if ((state.retainAllBlockThisTurn || (state.retainBlockCapThisTurn ?? 0) > 0) && preview.finalJury < remainingJury) {
          score -= 20; // don't blow up a Fortress wall we just paid to retain!
        }
      }
    }

    // Sweat healing (including Drama Cash-Out cool)
    const dramaCool =
      fx.sweatCoolFromDramaRatio && state.drama > 0
        ? Math.floor(state.drama * fx.sweatCoolFromDramaRatio)
        : 0;
    const totalCool = preview.repeat
      ? Math.max(0, -preview.repeat.sweat)
      : (fx.sweat && fx.sweat < 0 ? Math.abs(fx.sweat) : 0) + dramaCool;
    if (totalCool > 0 && state.sweat > 0) {
      const actualHeal = Math.min(state.sweat, totalCool);
      score += actualHeal * (risk.isLethal ? 8 : state.sweat >= state.maxSweat * 0.4 ? 4.8 : 2.2);
    }

    // Showman Stance Dance:
    // - Wait to Cash Out Drama if we still have affordable Drama ignition cards in hand!
    // - Strongly reward cashing out TOTAL CIRCUS before ending turn when facing big Sweat!
    const hasAffordableDramaBuilder = playable.some(
      (other) => other.idx !== e.idx && (other.card.effects.drama ?? 0) > 0 && !other.card.effects.cashOutDrama,
    );
    const hasAffordableEncore = playable.some(
      (other) => other.idx !== e.idx && (other.card.effects.refundEnergyAtTotalCircus ?? 0) > 0,
    );
    if (fx.cashOutDrama) {
      if (state.drama === 100 && hasAffordableEncore && state.energy >= cost + 1) {
        score -= 34; // fire Encore! FIRST while still at 100 Drama!
      } else if (state.drama < 100 && hasAffordableDramaBuilder && state.energy >= cost + 1) {
        score -= 22; // build Drama higher before cashing out!
      } else if (state.drama === 100 && risk.unblocked > 6) {
        // Huge value: exiting TOTAL CIRCUS removes ×1.5 incoming enemy Sweat!
        score += 24 + Math.ceil(risk.unblocked * 0.33) * blockUrgency;
      } else if (state.drama < 25) {
        score -= 14; // don't cash out empty Drama!
      }
    }
    if (fx.refundEnergyAtTotalCircus && state.drama === 100) {
      score += 36; // free Spotlight burst + Energy!
    } else if (fx.refundEnergyAtTotalCircus && state.drama < 100 && hasAffordableDramaBuilder && state.energy >= cost + 1) {
      score -= 24; // enter TOTAL CIRCUS FIRST before firing Encore!
    }
    // Sweat tax
    if (sweatCost > 0) {
      score -= sweatCost * (remainingSweat <= 15 ? 5.5 : 2.5);
    }

    // Card draw early in turn gives better sequencing choices
    const drawCount = (fx.draw ?? 0) + (preview.willTriggerGotcha ? (fx.drawOnGotcha ?? 0) : 0);
    if (drawCount > 0 && state.energy - cost >= 1) {
      score += drawCount * (state.cardsPlayedThisTurn === 0 ? 11 : 7.5);
    } else if (drawCount > 0) {
      score += drawCount * 2.5;
    }

    // Borrow Energy (e.g. Borrow Time) — great when we can use it cleanly or face lethal
    if (fx.energy && fx.energy > 0) {
      const unplayableExpensive = state.hand.some((other) => {
        const oc = getInstanceCardDef(roster, other);
        const oCost = getEffectiveCardCost(state, oc);
        return oCost > state.energy && oCost <= state.energy + fx.energy!;
      });
      if (risk.isLethal || remainingJury <= 30 || unplayableExpensive) {
        score += 42;
      } else if (fx.nextTurnEnergyPenalty) {
        score -= 12; // save borrow-time when not needed!
      } else {
        score += 18;
      }
    }

    // Drama value (higher for Showman, but disciplined about TOTAL CIRCUS ×1.5 incoming Sweat!)
    if (fx.drama && fx.drama > 0 && state.drama < 100) {
      const triggersCircus = state.drama + fx.drama >= 100;
      const dramaMult = state.archetype === 'SHOWMAN' ? 0.8 : 0.42;
      if (triggersCircus && remainingJury > 28 && risk.unblocked >= 8) {
        // Don't recklessly trigger TOTAL CIRCUS if enemy will smash us for ×1.5 Sweat!
        score += fx.drama * 0.25 - Math.ceil(risk.unblocked * 0.5) * blockUrgency;
      } else {
        score += fx.drama * dramaMult + (triggersCircus && remainingJury <= 28 ? 16 : 0);
      }
    } else if (fx.drama && fx.drama < 0 && state.drama === 100 && risk.unblocked > 6) {
      score += 18; // cooling off TOTAL CIRCUS saves huge incoming Sweat!
    }

    // Contempt management (Chaos wants Sanctions; non-Chaos avoids them!)
    const contemptDelta = fx.contempt ?? 0;
    if (contemptDelta > 0) {
      if (isChaos) {
        score += contemptDelta * 0.45;
      } else {
        const wouldSanction = state.contempt + contemptDelta >= 100;
        score -= wouldSanction ? 22 : contemptDelta * 0.25;
      }
    } else if (contemptDelta < 0 && !isChaos && state.contempt > 0) {
      const reduced = Math.min(state.contempt, Math.abs(contemptDelta));
      score += reduced * (state.contempt >= 60 ? 0.85 : 0.35);
    }

    // Respect Judge Stickler STRICT_PROCEDURE penalty
    if (
      state.judgeRuleId === 'STRICT_PROCEDURE' &&
      state.lastPlayedCardType !== null &&
      state.lastPlayedCardType === card.type &&
      !isChaos
    ) {
      const pen = card.type === 'DEFENSE' ? 5 : 8;
      score -= state.contempt + pen >= 100 ? 18 : 6;
    }

    // Energy efficiency bonus (keeps smart bot from leaving good 0E/refund plays idle)
    if (energyNet >= 0 && score > 0) {
      score += 6;
    }

    // Slight preference to play high-impact Exhaust cards when closing or in danger
    if (fx.exhaust && !risk.isLethal && remainingJury > 40 && card.id === 'neu_08') {
      score -= 8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = e.idx;
    }
  }

  return bestIdx;
}

function scoreDeckCardForDraft(
  archetype: Archetype,
  cardId: string,
  deckCardIds: string[],
): number {
  const card = getCardById(roster, cardId);
  const fx = card.effects;
  const isNeutral = 'archetype' in card && card.archetype === 'NEUTRAL';
  const onArch = 'archetype' in card && card.archetype === archetype;
  const copies = deckCardIds.filter((id) => id === cardId).length;
  const isGotcha = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;
  const deckSize = deckCardIds.length;
  const twoCostCount = deckCardIds.filter((id) => getCardById(roster, id).cost >= 2).length;
  const hasContemptRelief = deckCardIds.some((id) => (getCardById(roster, id).effects.contempt ?? 0) < 0);

  let score = 0;
  if (onArch) score += 16;
  if (isNeutral) score += 7;

  if ('rarity' in card) {
    if (card.rarity === 'RARE') score += 9;
    else if (card.rarity === 'UNCOMMON') score += 5;
    else score += 1;
  }

  // Strongly value archetype-defining synergies
  if (isGotcha) score += 11;
  if (card.cost === 0 && (fx.draw ?? 0) > 0) score += 10;
  if (cardId === 'sho_03' || cardId === 'sho_07' || cardId === 'sto_07' || cardId === 'sto_09') score += 10;
  if (cardId === 'inv_02' || cardId === 'inv_08' || cardId === 'cha_03' || cardId === 'cha_07' || cardId === 'cha_08' || cardId === 'cha_09') score += 9;
  if (cardId === 'sto_03' && archetype === 'STONEWALL') score += 6;

  // Smart Neutral picks where they fill genuine courtroom niches
  if (cardId === 'neu_09' || cardId === 'neu_10' || cardId === 'neu_11') score += 8;
  if ((cardId === 'neu_07' || cardId === 'neu_02') && archetype !== 'CHAOS_GREMLIN' && !hasContemptRelief) {
    score += 7;
  }
  if (cardId === 'neu_01') score += archetype === 'CHAOS_GREMLIN' ? 5 : 4; // Cold Water sweat cooling
  if (cardId === 'neu_03' && (archetype === 'SHOWMAN' || archetype === 'STONEWALL')) score += 4; // Sharp Question poise poke
  if (cardId === 'neu_05') score += 5; // Exhaust 2-draw cycle
  if (cardId === 'neu_08' && twoCostCount >= 3) score += 5;
  if (cardId === 'neu_12') score += archetype === 'CHAOS_GREMLIN' ? 10 : 6;
  if (archetype === 'CHAOS_GREMLIN' && cardId === 'neu_04') score += 5; // Cheap Shot feeds Sanctions

  // Penalize duplicates beyond 2 & bloated decks
  if (copies >= 2) score -= 10;
  if (deckSize >= 13) score -= 3;
  if (deckSize >= 15) score -= 5;

  // Avoid anti-synergy cards
  if (archetype === 'CHAOS_GREMLIN' && (fx.contempt ?? 0) < 0) score -= 18;
  if (archetype === 'CHAOS_GREMLIN' && isNeutral && cardId !== 'neu_01' && cardId !== 'neu_04' && cardId !== 'neu_10' && cardId !== 'neu_12' && cardId !== 'neu_09') {
    score -= 4;
  }
  if (archetype === 'STONEWALL' && isNeutral && (fx.block ?? 0) < 3 && (fx.witness ?? 0) === 0) {
    score -= 4;
  }
  if (archetype !== 'CHAOS_GREMLIN' && cardId === 'cha_01') score -= 10;

  return score;
}

function pickSmartDraftCard(
  archetype: Archetype,
  offer: string[],
  deckCardIds: string[],
): string | null {
  const ranked = offer
    .map((id) => ({ id, score: scoreDeckCardForDraft(archetype, id, deckCardIds) }))
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top) return null;
  // Skip weak filler once deck is already lean & strong
  const skipThreshold = deckCardIds.length >= 14 ? 15 : 10;
  return top.score >= skipThreshold ? top.id : null;
}

function pickSmartPurgeIndex(archetype: Archetype, deckCardIds: string[], upgraded: number[]): number {
  let worstIdx = 0;
  let worstScore = Infinity;
  deckCardIds.forEach((id, idx) => {
    const isUp = upgraded.includes(idx);
    const card = getCardById(roster, id);
    let value = isUp ? 25 : 0;
    if (id === 'sto_01') value += 5;
    else if (id === 'sto_02' && archetype !== 'STONEWALL') value += 6;
    else if (id === 'inv_05') value += 7;
    else if ('rarity' in card && card.rarity === 'COMMON') value += 10;
    else if ('rarity' in card && card.rarity === 'UNCOMMON') value += 18;
    else value += 26;
    if (value < worstScore) {
      worstScore = value;
      worstIdx = idx;
    }
  });
  return worstIdx;
}

function pickSmartUpgradeIndex(deckCardIds: string[], upgraded: number[]): number {
  let bestIdx = -1;
  let bestScore = -Infinity;
  deckCardIds.forEach((id, idx) => {
    if (upgraded.includes(idx)) return;
    const card = getCardById(roster, id);
    let score = 0;
    if ('upgrade' in card && card.upgrade?.cost !== undefined && card.upgrade.cost < card.cost) {
      score += 30; // energy cost reductions are S-tier!
    }
    if ('isGotchaPayoff' in card && card.isGotchaPayoff) score += 22;
    if ('rarity' in card && card.rarity === 'RARE') score += 16;
    else if ('rarity' in card && card.rarity === 'UNCOMMON') score += 10;
    else score += 4;
    if (id === 'inv_01' || id === 'inv_04' || id === 'sho_02' || id === 'sto_03' || id === 'sto_09' || id === 'cha_03' || id === 'cha_08') {
      score += 12;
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
  bot: BotMode,
): { won: boolean; turns: number; sweat: number; sanctions: number } {
  let { state } = createCombatState(roster, { seed, archetype, trialId });
  const initialDeckSize =
    state.drawPile.length + state.hand.length + state.discardPile.length + state.exhaustPile.length;
  assertCombatInvariants(state, initialDeckSize);

  while (state.phase === 'PLAYER_TURN' && state.turn <= MAX_TURNS) {
    const idx = bot === 'SMART' ? pickSmartCardIndex(state) : pickGreedyCardIndex(state);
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

function runFullDraftedRun(
  seed: number,
  archetype: Archetype,
  bot: BotMode,
  difficulty: 'STANDARD' | 'SUPREME' = 'STANDARD',
): RunReport {
  let { state } = createRunState(roster, { seed, archetype, difficulty });
  let guard = 0;
  let mistrialDeals = 0;
  let neutralPicks = 0;
  let draftChoices = 0;

  while (state.phase !== 'RUN_VICTORY' && state.phase !== 'RUN_DEFEAT' && guard < 700) {
    guard += 1;
    assertRunInvariants(state);
    if (state.phase === 'COMBAT' && state.activeCombat) {
      assertCombatInvariants(state.activeCombat, state.deckCardIds.length);
    }

    if (state.phase === 'MAP') {
      const choices = getSelectableNodeIds(state);
      const choiceNodes = choices
        .map((id) => state.mapNodes.find((n) => n.id === id))
        .filter((n): n is NonNullable<typeof n> => Boolean(n));
      let preferred = choices[0];
      if (bot === 'SMART' && choiceNodes.length > 1) {
        const sweatRatio = state.sweat / state.maxSweat;
        const scoreNode = (n: (typeof choiceNodes)[number]): number => {
          if (sweatRatio >= 0.45) {
            if (n.kind === 'RECESS') return 100;
            if (n.kind === 'PURGE' || n.kind === 'PLEA_BARGAIN') return 70;
            if (n.kind === 'NOTARIZE' || n.kind === 'RELIC_CACHE' || n.kind === 'COURTHOUSE_EVENT') return 55;
            return n.isElite ? 0 : 20;
          }
          if (sweatRatio <= 0.25) {
            if (n.isElite) return 95;
            if (n.kind === 'TRIAL') return 80;
            if (n.kind === 'RELIC_CACHE' || n.kind === 'NOTARIZE') return 65;
            return 35;
          }
          if (n.kind === 'RELIC_CACHE' || n.kind === 'NOTARIZE') return 80;
          if (n.kind === 'TRIAL' && !n.isElite) return 70;
          if (n.kind === 'RECESS' || n.kind === 'PURGE') return 55;
          return 40;
        };
        preferred = choiceNodes.reduce((best, cur) =>
          scoreNode(cur) > scoreNode(best) ? cur : best,
        ).id;
      }
      if (!preferred) break;
      state = dispatchRun(state, { type: 'SELECT_NODE', nodeId: preferred }, roster).state;
    } else if (state.phase === 'COMBAT' && state.activeCombat) {
      const c = state.activeCombat;
      const risk = getIncomingSweatNow(c);
      const hasPlayableDefense = c.hand.some((inst) => {
        const card = getInstanceCardDef(roster, inst);
        const cost = getEffectiveCardCost(c, card, inst);
        if (cost > c.energy) return false;
        const fx = card.effects;
        return (fx.block ?? 0) > 0 || (fx.blockFromDramaRatio ?? 0) > 0 || (fx.sweat ?? 0) < 0 || (fx.sweatCoolFromDramaRatio ?? 0) > 0;
      });
      const dealThreshold = 0.72;
      const shouldDeal =
        canCutMistrialDeal(c) &&
        (bot === 'SMART'
          ? (risk.isLethal && !hasPlayableDefense) ||
            (c.sweat >= Math.ceil(c.maxSweat * dealThreshold) &&
              c.juryScore < c.targetJuryScore * 0.8 &&
              !hasPlayableDefense)
          : c.sweat >= Math.ceil(c.maxSweat * dealThreshold) && c.juryScore < c.targetJuryScore * 0.85);
      // Smart briefcase item use before Mistrial Deal / playing cards
      if (bot === 'SMART' && c.itemSlots.length > 0) {
        const bagIdx = c.itemSlots.indexOf('itm_bagel');
        const espIdx = c.itemSlots.indexOf('itm_espresso');
        const tisIdx = c.itemSlots.indexOf('itm_tissues');
        const binIdx = c.itemSlots.indexOf('itm_binder');
        const subIdx = c.itemSlots.indexOf('itm_subpoena');
        const stkIdx = c.itemSlots.indexOf('itm_sticky_note');
        const brtIdx = c.itemSlots.indexOf('itm_breath_mint');
        let useIdx = -1;
        if (bagIdx >= 0 && c.juryScore + 9 >= c.targetJuryScore) useIdx = bagIdx;
        else if (tisIdx >= 0 && c.sweat >= c.maxSweat * 0.45) useIdx = tisIdx;
        else if (binIdx >= 0 && risk.isLethal) useIdx = binIdx;
        else if (espIdx >= 0 && c.sweat < c.maxSweat - 6 && (c.turn === 1 || c.hand.some((h) => getCardById(roster, h.cardId).type === 'PRECEDENT'))) useIdx = espIdx;
        else if (subIdx >= 0 && !c.witnessBroken && c.witnessCredibility <= 12) useIdx = subIdx;
        else if (brtIdx >= 0 && c.contempt >= 75 && c.archetype !== 'CHAOS_GREMLIN') useIdx = brtIdx;
        else if (stkIdx >= 0 && c.energy >= 2 && c.hand.length <= 2) useIdx = stkIdx;
        else if (bagIdx >= 0 && c.turn >= 5) useIdx = bagIdx;
        if (useIdx >= 0) {
          state = dispatchRun(
            state,
            { type: 'COMBAT_ACTION', action: { type: 'USE_ITEM', slotIndex: useIdx } },
            roster,
          ).state;
          continue;
        }
      }
      if (shouldDeal) {
        mistrialDeals += 1;
        state = dispatchRun(
          state,
          { type: 'COMBAT_ACTION', action: { type: 'CUT_MISTRIAL_DEAL' } },
          roster,
        ).state;
        continue;
      }
      const idx = bot === 'SMART' ? pickSmartCardIndex(c) : pickGreedyCardIndex(c);
      const action =
        idx >= 0 ? { type: 'PLAY_CARD' as const, handIndex: idx } : { type: 'END_TURN' as const };
      state = dispatchRun(state, { type: 'COMBAT_ACTION', action }, roster).state;
    } else if (state.phase === 'INTER_ACT') {
      const pref = ['rel_boss_01', 'rel_boss_02', 'rel_boss_03', 'rel_boss_04', 'rel_boss_05'];
      const chosen =
        bot === 'SMART'
          ? (pref.find((id) => state.act2BossRelicOffer.includes(id)) ??
            state.act2BossRelicOffer[0])
          : state.act2BossRelicOffer[0];
      state = chosen
        ? dispatchRun(state, { type: 'PICK_BOSS_RELIC', relicId: chosen }, roster).state
        : dispatchRun(state, { type: 'SKIP_BOSS_RELIC' }, roster).state;
    } else if (state.phase === 'DRAFT') {
      if (state.draftRelicOffer !== null) {
        state = dispatchRun(state, { type: 'CLAIM_DRAFT_RELIC' }, roster).state;
      }
      if (state.draftItemOffer !== null) {
        if (state.itemSlots.length < state.maxItemSlots) {
          state = dispatchRun(state, { type: 'CLAIM_DRAFT_ITEM' }, roster).state;
        } else {
          state = dispatchRun(state, { type: 'SKIP_DRAFT_ITEM' }, roster).state;
        }
      }
      draftChoices += 1;
      const pick =
        bot === 'SMART'
          ? pickSmartDraftCard(archetype, state.draftOffer, state.deckCardIds)
          : pickGreedyDraftCard(archetype, state.draftOffer);
      if (pick) {
        const pickedDef = getCardById(roster, pick);
        if ('archetype' in pickedDef && pickedDef.archetype === 'NEUTRAL') {
          neutralPicks += 1;
        }
        state = dispatchRun(state, { type: 'PICK_DRAFT_CARD', cardId: pick }, roster).state;
      } else {
        state = dispatchRun(state, { type: 'SKIP_DRAFT' }, roster).state;
      }
    } else if (state.phase === 'EVENT') {
      if (state.eventResult?.itemOfferId) {
        state = dispatchRun(state, { type: 'RESOLVE_EVENT_ITEM', replaceSlotIndex: null }, roster).state;
      } else if (state.eventResult !== null) {
        state = dispatchRun(state, { type: 'DISMISS_EVENT_RESULT' }, roster).state;
      } else if (state.purgeMode) {
        const idx =
          bot === 'SMART'
            ? pickSmartPurgeIndex(archetype, state.deckCardIds, state.upgradedDeckIndices)
            : 0;
        state = dispatchRun(state, { type: 'PURGE_CARD', deckIndex: idx }, roster).state;
      } else if (state.upgradeMode) {
        const upgIdx =
          bot === 'SMART'
            ? pickSmartUpgradeIndex(state.deckCardIds, state.upgradedDeckIndices)
            : state.deckCardIds.findIndex((_, i) => !state.upgradedDeckIndices.includes(i));
        state =
          upgIdx >= 0
            ? dispatchRun(state, { type: 'UPGRADE_CARD', deckIndex: upgIdx }, roster).state
            : dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
      } else {
        if (bot === 'SMART') {
          const recess = state.eventOptions.find((o) => o.id === 'take_recess');
          const safe = state.eventOptions.find((o) => !o.gamble && !o.isWalkAway);
          const gamble = state.eventOptions.find((o) => o.gamble);
          const opt =
            recess && state.sweat >= Math.ceil(state.maxSweat * 0.28)
              ? recess
              : state.sweat >= Math.ceil(state.maxSweat * 0.55) && safe
                ? safe
                : (safe ?? gamble ?? state.eventOptions[0]);
          state = opt
            ? dispatchRun(state, { type: 'CHOOSE_EVENT_OPTION', optionId: opt.id }, roster).state
            : dispatchRun(state, { type: 'SKIP_EVENT' }, roster).state;
        } else {
          const recess = state.eventOptions.find((o) => o.id === 'take_recess');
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
  }

  assertRunInvariants(state);
  if (state.activeCombat) assertCombatInvariants(state.activeCombat, state.deckCardIds.length);
  const lost = state.phase === 'RUN_DEFEAT';
  return {
    won: state.phase === 'RUN_VICTORY',
    reachedAct2: state.act === 2,
    unfinished: !lost && state.phase !== 'RUN_VICTORY',
    trialsWon: state.trialsWon,
    turns: state.totalTurns,
    diedAtTrial: lost ? state.trialsWon + 1 : null,
    relics: state.relicIds.length,
    upgrades: state.upgradedDeckIndices.length,
    sweatAtEnd: state.sweat,
    mistrialDeals,
    sanctionsTotal: state.totalSanctions +
      (state.phase === 'COMBAT' ? (state.activeCombat?.sanctionsCount ?? 0) : 0),
    deckSizeEnd: state.deckCardIds.length,
    neutralPicks,
    draftChoices,
    judgeAtLoss: lost ? (state.activeCombat?.judgeRuleId ?? null) : null,
    witnessAtLoss: lost ? (state.activeCombat?.witnessName ?? null) : null,
    traitAtLoss: lost ? (state.activeCombat?.witnessTraitName ?? null) : null,
  };
}

function summarizeRunSuite(label: string, bot: BotMode, difficulty: 'STANDARD' | 'SUPREME') {
  console.log(`\n${label}`);
  console.log('-------------------------------------------------------------------------------------------------');
  console.log('Archetype      | Act1% | Win%  | Avg Trials | Avg Turns | Avg Deck | Sanct | Unfinished | Deaths by trial');
  console.log('-------------------------------------------------------------------------------------------------');
  const judgeDeaths = new Map<string, number>();
  const witnessDeaths = new Map<string, number>();

  for (const archetype of roster.archetypes) {
    let wins = 0;
    let act1Clears = 0;
    let trialsSum = 0;
    let turnsSum = 0;
    let deckSum = 0;
    let sanctSum = 0;
    let unfinished = 0;
    const deathBuckets = new Map<number, number>();

    for (let s = 1; s <= RUNS_PER_ARCH; s++) {
      const r = runFullDraftedRun(s * 2027, archetype, bot, difficulty);
      if (r.unfinished) unfinished += 1;
      if (r.won) wins += 1;
      if (r.reachedAct2 || r.won) act1Clears += 1;
      trialsSum += r.trialsWon;
      turnsSum += r.turns;
      deckSum += r.deckSizeEnd;
      sanctSum += r.sanctionsTotal;
      if (r.diedAtTrial !== null) {
        deathBuckets.set(r.diedAtTrial, (deathBuckets.get(r.diedAtTrial) ?? 0) + 1);
      }
      if (r.judgeAtLoss) judgeDeaths.set(r.judgeAtLoss, (judgeDeaths.get(r.judgeAtLoss) ?? 0) + 1);
      if (r.witnessAtLoss)
        witnessDeaths.set(r.witnessAtLoss, (witnessDeaths.get(r.witnessAtLoss) ?? 0) + 1);
    }

    const bucketStr = [...deathBuckets].sort(([a], [b]) => a - b)
      .map(([trial, count]) => `T${trial}=${count}`).join(' ');
    console.log(
      `${archetype.padEnd(14)} | ${`${Math.round((act1Clears / RUNS_PER_ARCH) * 100)}%`.padStart(4)}  | ${`${Math.round((wins / RUNS_PER_ARCH) * 100)}%`.padStart(4)}  | ${(trialsSum / RUNS_PER_ARCH).toFixed(2).padStart(10)} | ${(turnsSum / RUNS_PER_ARCH).toFixed(1).padStart(9)} | ${(deckSum / RUNS_PER_ARCH).toFixed(1).padStart(8)} | ${(sanctSum / RUNS_PER_ARCH).toFixed(1).padStart(5)} | ${String(unfinished).padStart(10)} | ${bucketStr || 'none'}`,
    );
  }
  const topOf = (m: Map<string, number>) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
  console.log(`  Top Losses — Judges: ${topOf(judgeDeaths)}`);
  console.log(`  Top Losses — Witnesses: ${topOf(witnessDeaths)}`);
}

console.log(`Mistrial Deal — Balance Simulator (${SEEDS_PER_MATCHUP} seeds/matchup, Draw 4)`);
console.log('-----------------------------------------------------------------------------------------');
console.log('Trial    | Archetype      | Greedy% (T) | Smart%  (T) | Smart Sweat | Smart Sanct');
console.log('-----------------------------------------------------------------------------------------');

for (const trial of roster.trials) {
  for (const archetype of roster.archetypes) {
    let gWins = 0;
    let gTurns = 0;
    let sWins = 0;
    let sTurns = 0;
    let sSweat = 0;
    let sSanct = 0;

    for (let s = 1; s <= SEEDS_PER_MATCHUP; s++) {
      const g = runTrial(s * 1009, archetype, trial.id, 'GREEDY');
      if (g.won) gWins += 1;
      gTurns += g.turns;

      const sm = runTrial(s * 1009, archetype, trial.id, 'SMART');
      if (sm.won) sWins += 1;
      sTurns += sm.turns;
      sSweat += sm.sweat;
      sSanct += sm.sanctions;
    }

    const gStr = `${`${Math.round((gWins / SEEDS_PER_MATCHUP) * 100)}%`.padStart(4)} (${(gTurns / SEEDS_PER_MATCHUP).toFixed(1)})`;
    const sStr = `${`${Math.round((sWins / SEEDS_PER_MATCHUP) * 100)}%`.padStart(4)} (${(sTurns / SEEDS_PER_MATCHUP).toFixed(1)})`;
    console.log(
      `${trial.id.padEnd(8)} | ${archetype.padEnd(14)} | ${gStr.padEnd(11)} | ${sStr.padEnd(11)} | ${`${(sSweat / SEEDS_PER_MATCHUP).toFixed(1)}/50`.padStart(11)} | ${(sSanct / SEEDS_PER_MATCHUP).toFixed(2).padStart(11)}`,
    );
  }
}

summarizeRunSuite('STANDARD — Greedy Bot (200 runs/archetype)', 'GREEDY', 'STANDARD');
summarizeRunSuite('STANDARD — Smart Bot (200 runs/archetype, intent+sequencing+Neutral+skip)', 'SMART', 'STANDARD');
summarizeRunSuite('SUPREME — Greedy Bot (200 runs/archetype)', 'GREEDY', 'SUPREME');
summarizeRunSuite('SUPREME — Smart Bot (200 runs/archetype, intent+sequencing+Neutral+skip)', 'SMART', 'SUPREME');

console.log('-----------------------------------------------------------------------------------------');
console.log('Simulation finished with zero invariant violations. Unfinished runs are reported separately.');
