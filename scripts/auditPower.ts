import { loadRosterData } from '../src/engine/dataLoader';
import type { CardDefinition } from '../src/types/cards';
import { GOTCHA_JURY_PER_EVIDENCE } from '../src/engine/combatMath';

const roster = loadRosterData();

const RARITY_BUDGET: Record<'COMMON' | 'UNCOMMON' | 'RARE', number> = {
  COMMON: 7,
  UNCOMMON: 11,
  RARE: 15,
};

const NEUTRAL_PENALTY = 1; // Neutral baseline: 6 / 10 / 14 at 1E

const TOLERANCE = 3.5;

const EXEMPT_CARDS: Record<string, string> = {
  neu_08: 'tempo',
  neu_12: 'tempo',
};

const CLEAN_BLOCK_RATIOS = new Set([0.5, 1, 1.5, 2]);
const CLEAN_DRAMA_RATIOS = new Set([0.1, 0.2, 0.3]);

interface CardAuditResult {
  card: CardDefinition;
  score: number;
  target: number;
  delta: number;
  flag: 'OK' | 'OVER' | 'UNDER' | 'EXEMPT';
  complexityIssues: string[];
  breakdown: string;
}

function countEffectLines(card: CardDefinition): number {
  const fx = card.effects;
  let count = 0;
  const countedKeys: Array<keyof typeof fx> = [
    'jury',
    'evidence',
    'block',
    'draw',
    'witness',
    'sweat',
    'drama',
    'contempt',
    'energy',
    'nextTurnEnergyPenalty',
    'refundEnergyOnGotcha',
    'drawOnGotcha',
    'bonusAtTotalCircus',
    'refundEnergyAtTotalCircus',
    'cashOutDrama',
    'juryFromDramaRatio',
    'blockFromDramaRatio',
    'sweatCoolFromDramaRatio',
    'juryPerSanction',
    'witnessPerSanction',
    'blockPerSanction',
    'refundEnergyIfSanctioned',
    'juryFromBlockRatio',
    'witnessFromBlockRatio',
    'multiplyBlock',
    'cashOutBlock',
    'retainBlockCap',
    'retainAllBlock',
    'juryIfHasBlock',
    'witnessIfHasBlock',
    'juryIfBlockAtLeast',
    'juryIfWitnessCracked',
    'blockIfDramaAtLeast',
    'blockIfHoldingSanction',
    'clearRedactions',
    'installPrecedent',
  ];
  for (const k of countedKeys) {
    const val = fx[k];
    if (val !== undefined && val !== 0 && val !== false) count += 1;
  }
  if (card.isGotchaPayoff) count += 1;
  return count;
}

function checkComplexity(card: CardDefinition): string[] {
  const issues: string[] = [];
  const rarity = card.rarity ?? 'COMMON';
  const lines = countEffectLines(card);
  const maxLines = rarity === 'COMMON' ? 2 : 3;
  if (lines > maxLines && !EXEMPT_CARDS[card.id]) {
    issues.push(`${lines} effects (max ${maxLines} for ${rarity})`);
  }
  const fx = card.effects;
  if (fx.juryFromBlockRatio !== undefined && !CLEAN_BLOCK_RATIOS.has(fx.juryFromBlockRatio)) {
    issues.push(`ugly juryFromBlockRatio ${fx.juryFromBlockRatio}`);
  }
  if (fx.witnessFromBlockRatio !== undefined && !CLEAN_BLOCK_RATIOS.has(fx.witnessFromBlockRatio)) {
    issues.push(`ugly witnessFromBlockRatio ${fx.witnessFromBlockRatio}`);
  }
  if (fx.juryFromDramaRatio !== undefined && !CLEAN_DRAMA_RATIOS.has(fx.juryFromDramaRatio)) {
    issues.push(`ugly juryFromDramaRatio ${fx.juryFromDramaRatio}`);
  }
  if (fx.blockFromDramaRatio !== undefined && !CLEAN_DRAMA_RATIOS.has(fx.blockFromDramaRatio)) {
    issues.push(`ugly blockFromDramaRatio ${fx.blockFromDramaRatio}`);
  }
  if (fx.sweatCoolFromDramaRatio !== undefined && !CLEAN_DRAMA_RATIOS.has(fx.sweatCoolFromDramaRatio)) {
    issues.push(`ugly sweatCoolFromDramaRatio ${fx.sweatCoolFromDramaRatio}`);
  }
  return issues;
}

function scoreCard(card: CardDefinition): CardAuditResult {
  const fx = card.effects;
  let score = 0;
  const parts: string[] = [];

  const add = (label: string, val: number) => {
    if (val === 0) return;
    score += val;
    parts.push(`${label}:${val > 0 ? '+' : ''}${Number(val.toFixed(1))}`);
  };

  if (fx.jury) add('J', fx.jury * 1.0);
  if (fx.evidence) add('Ev', fx.evidence * 2.0);
  if (fx.block) add('B', fx.block * 1.3);
  if (fx.draw) add('D', fx.draw * 4.0);
  if (fx.witness) add('W', Math.abs(fx.witness) * 0.7);
  if (fx.sweat) add('Sw', fx.sweat < 0 ? Math.abs(fx.sweat) * 1.5 : -fx.sweat * 1.5);
  if (fx.drama) {
    const rate = fx.drama > 0 ? (card.archetype === 'SHOWMAN' ? 0.15 : 0.1) : 0.1;
    add('Dr', Math.abs(fx.drama) * rate);
  }
  if (fx.contempt) {
    if (fx.contempt > 0) {
      const rate = card.archetype === 'CHAOS_GREMLIN' ? 0.1 : -0.1;
      add('C', fx.contempt * rate);
    } else {
      add('C', Math.abs(fx.contempt) * 0.15);
    }
  }
  if (fx.energy) add('E', fx.energy * 6.5);
  if (fx.nextTurnEnergyPenalty) add('nE', -fx.nextTurnEnergyPenalty * 5.5);
  if (fx.exhaust) add('Exh', -1.0);

  // Canonical mid-trial benchmark values for conditional/scaling effects
  if (card.isGotchaPayoff) {
    const rate = fx.gotchaJuryPerEvidence ?? GOTCHA_JURY_PER_EVIDENCE;
    add(`G(3Ev×${rate})`, 3 * rate);
  }
  if (fx.drawOnGotcha) add('DrG', fx.drawOnGotcha * 3.0);
  if (fx.juryPerSanction) add('J/S(2)', fx.juryPerSanction * 2 * 1.0);
  if (fx.witnessPerSanction) add('W/S(2)', Math.abs(fx.witnessPerSanction) * 2 * 0.7);
  if (fx.blockPerSanction) add('B/S(2)', fx.blockPerSanction * 2 * 1.3);
  if (fx.refundEnergyIfSanctioned) add('rE(S)', fx.refundEnergyIfSanctioned * 4.5);
  if (fx.juryFromBlockRatio) add('J/B(8)', Math.floor(8 * fx.juryFromBlockRatio) * 1.0);
  if (fx.witnessFromBlockRatio) add('W/B(8)', Math.floor(8 * fx.witnessFromBlockRatio) * 0.7);
  if (fx.multiplyBlock && fx.multiplyBlock > 1) {
    add(`×${fx.multiplyBlock}B(10)`, 10 * (fx.multiplyBlock - 1) * 1.3);
  }
  if (fx.cashOutBlock) add('COB', -2.5);
  if (fx.retainAllBlock) add('RetAll', 5.0);
  else if (fx.retainBlockCap) add(`Ret≤${fx.retainBlockCap}`, fx.retainBlockCap * 0.45);
  if (fx.juryIfHasBlock) add('J|B', fx.juryIfHasBlock * 0.75);
  if (fx.witnessIfHasBlock) add('W|B', Math.abs(fx.witnessIfHasBlock) * 0.75 * 0.7);
  if (fx.juryIfBlockAtLeast) add(`J|B≥${fx.blockThreshold ?? 0}`, fx.juryIfBlockAtLeast * 0.7);
  if (fx.juryIfWitnessCracked) add('J|Crk', fx.juryIfWitnessCracked * 0.55);
  if (fx.blockIfDramaAtLeast) {
    add(`B|D≥${fx.dramaThreshold ?? 0}`, fx.blockIfDramaAtLeast * 1.3 * 0.7);
  }
  if (fx.blockIfHoldingSanction) add('B|Snc', fx.blockIfHoldingSanction * 1.3 * 0.55);
  if (fx.juryFromDramaRatio) add('J/D(75)', Math.floor(75 * fx.juryFromDramaRatio) * 1.0);
  if (fx.blockFromDramaRatio) add('B/D(75)', Math.floor(75 * fx.blockFromDramaRatio) * 1.3);
  if (fx.sweatCoolFromDramaRatio) add('Sw/D(75)', Math.floor(75 * fx.sweatCoolFromDramaRatio) * 1.5);
  if (fx.cashOutDrama) add('CO', -1.0);
  if (fx.bonusAtTotalCircus) add('CJ', fx.bonusAtTotalCircus * 0.5);
  if (fx.refundEnergyAtTotalCircus) add('CE', fx.refundEnergyAtTotalCircus * 3.25);
  if (fx.clearRedactions) add('Unred', 3.0);
  if (fx.installPrecedent) {
    const { id, amount, secondaryAmount } = fx.installPrecedent;
    if (id === 'prec_stare_decisis') add('Prec(Ev/t)', amount * 2.0 * 4.2);
    else if (id === 'prec_play_to_cameras') {
      add('Prec(Dr)', amount * 1.0 * 6 + (secondaryAmount ?? 0) * 0.15 * 6 + 6);
    } else if (id === 'prec_standing_objection') {
      add('Prec(B/t)', amount * 1.3 * 4 + (secondaryAmount ?? 0) * 1.3);
    } else if (id === 'prec_contempt_as_art') {
      add('Prec(S)', (6.5 + amount) * 2 + 8);
    }
  }

  const rarity = card.rarity ?? 'COMMON';
  const costAdj = card.cost === 0 ? -3.5 : card.cost === 2 ? 6 : card.cost === 3 ? 16 : 0;
  const archAdj = card.archetype === 'NEUTRAL' ? -NEUTRAL_PENALTY : 0;
  const target = RARITY_BUDGET[rarity] + costAdj + archAdj;
  const roundedScore = Number(score.toFixed(1));
  const delta = Number((roundedScore - target).toFixed(1));

  let flag: CardAuditResult['flag'] = 'OK';
  if (EXEMPT_CARDS[card.id]) flag = 'EXEMPT';
  else if (delta > TOLERANCE) flag = 'OVER';
  else if (delta < -TOLERANCE) flag = 'UNDER';

  return {
    card,
    score: roundedScore,
    target,
    delta,
    flag,
    complexityIssues: checkComplexity(card),
    breakdown: parts.join(' '),
  };
}

const results = roster.cards.map(scoreCard);
console.log('Mistrial Deal — Card Power & Complexity Audit (Archetype 7/11/15, Neutral 6/10/14; 0E:-3.5, 2E:+6, 3E:+12)');
console.log('-----------------------------------------------------------------------------------------------');
for (const r of results) {
  const c = r.card;
  const rarity = (c.rarity ?? 'COMMON').slice(0, 3);
  const sign = r.delta >= 0 ? '+' : '';
  const tag = r.flag === 'EXEMPT' ? `EX:${EXEMPT_CARDS[c.id]}` : r.flag;
  const cx = r.complexityIssues.length > 0 ? `  !! ${r.complexityIssues.join('; ')}` : '';
  console.log(
    `${c.id} | ${c.archetype.slice(0, 3)} | ${c.cost}E | ${rarity} | ${String(r.score).padStart(4)}/${String(r.target).padStart(4)} (${`${sign}${r.delta.toFixed(1)}`.padStart(5)}) [${tag.padEnd(9)}] | ${c.name.padEnd(23)} | ${r.breakdown}${cx}`,
  );
}

console.log('\nStarter Deck Template Check (10 COMMON cards, strictly 3 unique cards, 0 random Neutral):');
for (const arch of roster.archetypes) {
  const s = roster.starterDecks[arch];
  const pool = roster.cards.filter((c) => c.archetype === arch);
  const poolCounts = { COMMON: 0, UNCOMMON: 0, RARE: 0 };
  for (const c of pool) poolCounts[c.rarity ?? 'COMMON'] += 1;
  const fixedCounts = { COMMON: 0, UNCOMMON: 0, RARE: 0 };
  for (const id of s.cardIds) {
    const c = roster.cards.find((card) => card.id === id);
    if (c) fixedCounts[c.rarity ?? 'COMMON'] += 1;
  }
  const uniqueCount = new Set(s.cardIds).size;
  console.log(
    `  ${arch.padEnd(14)} | Fixed(${s.cardIds.length}, ${uniqueCount} unique): ${fixedCounts.COMMON}C/${fixedCounts.UNCOMMON}U/${fixedCounts.RARE}R + ${s.randomNeutralCommons ?? 0} rand Neu | Pool(${pool.length}): ${poolCounts.COMMON}C/${poolCounts.UNCOMMON}U/${poolCounts.RARE}R`,
  );
}

const overs = results.filter((r) => r.flag === 'OVER');
const unders = results.filter((r) => r.flag === 'UNDER');
const cxCount = results.filter((r) => r.complexityIssues.length > 0).length;
console.log(
  `\nSummary: ${overs.length} OVER, ${unders.length} UNDER, ${results.filter((r) => r.flag === 'OK').length} OK, ${results.filter((r) => r.flag === 'EXEMPT').length} EXEMPT, ${cxCount} COMPLEXITY ISSUES`,
);
