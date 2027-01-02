import { GOTCHA_JURY_PER_EVIDENCE } from '../engine/combatMath';
import type { AnyCardDefinition } from '../engine/dataLoader';

export type EffectTone =
  | 'jury'
  | 'block'
  | 'evidence'
  | 'drama'
  | 'contempt'
  | 'witness'
  | 'danger'
  | 'neutral';

export interface FormattedEffect {
  text: string;
  tone: EffectTone;
  metric?: 'jury' | 'block' | 'contempt' | 'witness' | 'drama' | 'evidence' | 'gotcha';
}

export function getCardArchetypeLabel(card: AnyCardDefinition): string {
  if (!('archetype' in card)) return 'Sanction';
  switch (card.archetype) {
    case 'INVESTIGATOR':
      return 'Investigator';
    case 'SHOWMAN':
      return 'Showman';
    case 'STONEWALL':
      return 'Stonewall';
    case 'CHAOS_GREMLIN':
      return 'Chaos';
    case 'NEUTRAL':
      return 'Neutral';
  }
}

export function getCardArchetypeClass(card: AnyCardDefinition): string {
  if (!('archetype' in card)) return 'md-card--SANCTION';
  return `md-card--${card.archetype}`;
}

function formatPerTenDrama(ratio: number): number {
  return Math.max(1, Math.round(ratio * 10));
}

export function formatCardEffectItems(card: AnyCardDefinition): FormattedEffect[] {
  const items: FormattedEffect[] = [];
  const fx = card.effects;
  const isGotchaPayoff = 'isGotchaPayoff' in card && card.isGotchaPayoff === true;

  if (fx.jury !== undefined && fx.jury !== 0) {
    items.push({
      text: `${fx.jury > 0 ? '+' : ''}${fx.jury} Jury`,
      tone: 'jury',
      metric: 'jury',
    });
  }
  if (fx.juryPerSanction !== undefined && fx.juryPerSanction !== 0) {
    items.push({
      text: `+${fx.juryPerSanction} Jury per Sanction`,
      tone: 'jury',
    });
  }
  if (fx.block !== undefined && fx.block !== 0) {
    items.push({
      text: `+${fx.block} Block`,
      tone: 'block',
      metric: 'block',
    });
  }
  if (fx.juryFromBlockRatio !== undefined && fx.juryFromBlockRatio > 0) {
    items.push({
      text:
        fx.juryFromBlockRatio === 1
          ? 'Gain Jury equal to Block'
          : fx.juryFromBlockRatio === 0.5
            ? 'Gain half your Block as Jury'
            : `Gain ${Number(fx.juryFromBlockRatio.toFixed(2))}× Block as Jury`,
      tone: 'jury',
    });
  }
  if (fx.witness !== undefined && fx.witness !== 0) {
    items.push({
      text: fx.witness < 0 ? `Break ${Math.abs(fx.witness)} Nerve` : `+${fx.witness} Nerve`,
      tone: 'witness',
      metric: 'witness',
    });
  }
  if (fx.witnessFromBlockRatio !== undefined && fx.witnessFromBlockRatio > 0) {
    items.push({
      text:
        fx.witnessFromBlockRatio === 1
          ? 'Break Nerve equal to Block'
          : `Break ${Number(fx.witnessFromBlockRatio.toFixed(2))}× Block as Nerve`,
      tone: 'witness',
    });
  }
  if (fx.juryIfHasBlock !== undefined && fx.juryIfHasBlock > 0) {
    items.push({
      text: `If Blocked: +${fx.juryIfHasBlock} Jury`,
      tone: 'jury',
    });
  }
  if (fx.witnessIfHasBlock !== undefined && fx.witnessIfHasBlock !== 0) {
    items.push({
      text: `If Blocked: Break ${Math.abs(fx.witnessIfHasBlock)} Nerve`,
      tone: 'witness',
    });
  }
  if (fx.juryIfBlockAtLeast !== undefined && fx.juryIfBlockAtLeast > 0) {
    items.push({
      text: `At ${fx.blockThreshold ?? 0}+ Block: +${fx.juryIfBlockAtLeast} Jury`,
      tone: 'jury',
    });
  }
  if (fx.juryIfWitnessCracked !== undefined && fx.juryIfWitnessCracked > 0) {
    items.push({
      text: `If Cracked: +${fx.juryIfWitnessCracked} Jury`,
      tone: 'jury',
    });
  }
  if (fx.blockIfDramaAtLeast !== undefined && fx.blockIfDramaAtLeast > 0) {
    items.push({
      text: `At ${fx.dramaThreshold ?? 0}+ Drama: +${fx.blockIfDramaAtLeast} Block`,
      tone: 'block',
    });
  }
  if (fx.blockIfHoldingSanction !== undefined && fx.blockIfHoldingSanction > 0) {
    items.push({
      text: `If holding Sanction: +${fx.blockIfHoldingSanction} Block`,
      tone: 'block',
    });
  }
  if (
    fx.bonusAtTotalCircus !== undefined &&
    fx.bonusAtTotalCircus > 0 &&
    fx.refundEnergyAtTotalCircus !== undefined &&
    fx.refundEnergyAtTotalCircus > 0
  ) {
    items.push({
      text: `At 100 Drama: +${fx.bonusAtTotalCircus} Jury & +${fx.refundEnergyAtTotalCircus} Energy`,
      tone: 'drama',
    });
  } else {
    if (fx.bonusAtTotalCircus !== undefined && fx.bonusAtTotalCircus > 0) {
      items.push({
        text: `At 100 Drama: +${fx.bonusAtTotalCircus} Jury`,
        tone: 'drama',
      });
    }
    if (fx.refundEnergyAtTotalCircus !== undefined && fx.refundEnergyAtTotalCircus > 0) {
      items.push({
        text: `At 100 Drama: +${fx.refundEnergyAtTotalCircus} Energy`,
        tone: 'drama',
      });
    }
  }
  const hasDramaSpendRatio =
    fx.cashOutDrama === true &&
    ((fx.juryFromDramaRatio ?? 0) > 0 ||
      (fx.blockFromDramaRatio ?? 0) > 0 ||
      (fx.sweatCoolFromDramaRatio ?? 0) > 0);
  if (fx.juryFromDramaRatio !== undefined && fx.juryFromDramaRatio > 0) {
    const perTen = formatPerTenDrama(fx.juryFromDramaRatio);
    items.push({
      text: hasDramaSpendRatio
        ? `Spend Drama: +${perTen} Jury per 10`
        : `+${perTen} Jury per 10 Drama`,
      tone: 'jury',
    });
  }
  if (fx.blockFromDramaRatio !== undefined && fx.blockFromDramaRatio > 0) {
    const perTen = formatPerTenDrama(fx.blockFromDramaRatio);
    items.push({
      text: hasDramaSpendRatio
        ? `Spend Drama: +${perTen} Block per 10`
        : `+${perTen} Block per 10 Drama`,
      tone: 'block',
    });
  }
  if (fx.sweatCoolFromDramaRatio !== undefined && fx.sweatCoolFromDramaRatio > 0) {
    const perTen = formatPerTenDrama(fx.sweatCoolFromDramaRatio);
    items.push({
      text: hasDramaSpendRatio
        ? `Spend Drama: Cool ${perTen} Sweat per 10`
        : `Cool ${perTen} Sweat per 10 Drama`,
      tone: 'jury',
    });
  }
  if (fx.multiplyBlock !== undefined && fx.multiplyBlock > 1) {
    items.push({
      text: fx.multiplyBlock === 2 ? 'Double your Block' : `Multiply Block by ${fx.multiplyBlock}`,
      tone: 'block',
    });
  }
  if (fx.retainAllBlock === true) {
    items.push({
      text: 'Keep all Block next turn',
      tone: 'block',
    });
  } else if (fx.retainBlockCap !== undefined && fx.retainBlockCap > 0) {
    items.push({
      text: `Keep up to ${fx.retainBlockCap} Block`,
      tone: 'block',
    });
  }
  if (fx.cashOutBlock === true) {
    items.push({
      text: 'Spend all Block',
      tone: 'danger',
    });
  }
  if (fx.blockPerSanction !== undefined && fx.blockPerSanction !== 0) {
    items.push({
      text: `+${fx.blockPerSanction} Block per Sanction`,
      tone: 'block',
    });
  }
  if (fx.evidence !== undefined && fx.evidence !== 0) {
    items.push({
      text: `${fx.evidence > 0 ? '+' : ''}${fx.evidence} Evidence`,
      tone: fx.evidence > 0 ? 'evidence' : 'danger',
      metric: 'evidence',
    });
  }
  if (fx.witnessPerSanction !== undefined && fx.witnessPerSanction !== 0) {
    items.push({
      text: `Break ${Math.abs(fx.witnessPerSanction)} Nerve per Sanction`,
      tone: 'witness',
    });
  }
  if (fx.drama !== undefined && fx.drama !== 0) {
    items.push({
      text: `${fx.drama > 0 ? '+' : ''}${fx.drama} Drama`,
      tone: 'drama',
      metric: 'drama',
    });
  }
  if (fx.contempt !== undefined && fx.contempt !== 0) {
    items.push({
      text: `${fx.contempt > 0 ? '+' : ''}${fx.contempt} Contempt`,
      tone: fx.contempt > 0 ? 'contempt' : 'jury',
      metric: 'contempt',
    });
  }
  if (fx.sweat !== undefined && fx.sweat !== 0) {
    items.push({
      text: fx.sweat > 0 ? `Take ${fx.sweat} Sweat` : `Cool ${Math.abs(fx.sweat)} Sweat`,
      tone: fx.sweat > 0 ? 'danger' : 'jury',
    });
  }
  if (fx.draw !== undefined && fx.draw > 0) {
    items.push({
      text: `Draw ${fx.draw}`,
      tone: 'neutral',
    });
  }
  if (fx.cashOutDrama === true && !hasDramaSpendRatio) {
    items.push({
      text: 'Clear all Drama',
      tone: 'drama',
    });
  }
  if (fx.energy !== undefined && fx.energy !== 0) {
    items.push({
      text: fx.energy > 0 ? `+${fx.energy} Energy` : `${fx.energy} Energy`,
      tone: fx.energy > 0 ? 'evidence' : 'danger',
    });
  }
  if (fx.nextTurnEnergyPenalty !== undefined && fx.nextTurnEnergyPenalty > 0) {
    items.push({
      text: `Next turn: −${fx.nextTurnEnergyPenalty} Energy`,
      tone: 'danger',
    });
  }
  if (isGotchaPayoff) {
    const rate = fx.gotchaJuryPerEvidence ?? GOTCHA_JURY_PER_EVIDENCE;
    items.push({
      text: `Spend Evidence: +${rate} Jury each`,
      tone: 'evidence',
      metric: 'gotcha',
    });
  }
  if (fx.refundEnergyOnGotcha !== undefined && fx.refundEnergyOnGotcha > 0) {
    items.push({
      text: `GOTCHA: +${fx.refundEnergyOnGotcha} Energy`,
      tone: 'evidence',
    });
  }
  if (fx.drawOnGotcha !== undefined && fx.drawOnGotcha > 0) {
    items.push({
      text: `GOTCHA: Draw ${fx.drawOnGotcha}`,
      tone: 'evidence',
    });
  }
  if (fx.refundEnergyIfSanctioned !== undefined && fx.refundEnergyIfSanctioned > 0) {
    items.push({
      text: `If Sanctioned: +${fx.refundEnergyIfSanctioned} Energy`,
      tone: 'contempt',
    });
  }
  if (fx.unplayedEndOfTurnSweat !== undefined && fx.unplayedEndOfTurnSweat > 0) {
    items.push({
      text: `If unplayed: Take ${fx.unplayedEndOfTurnSweat} Sweat`,
      tone: 'danger',
    });
  }
  if (
    fx.unplayedEndOfTurnContempt !== undefined &&
    fx.unplayedEndOfTurnContempt > 0 &&
    fx.unplayedNextTurnDrawPenalty !== undefined &&
    fx.unplayedNextTurnDrawPenalty > 0
  ) {
    items.push({
      text: `If unplayed: +${fx.unplayedEndOfTurnContempt} Contempt & −${fx.unplayedNextTurnDrawPenalty} Draw`,
      tone: 'danger',
    });
  } else {
    if (fx.unplayedEndOfTurnContempt !== undefined && fx.unplayedEndOfTurnContempt > 0) {
      items.push({
        text: `If unplayed: +${fx.unplayedEndOfTurnContempt} Contempt`,
        tone: 'danger',
      });
    }
    if (fx.unplayedNextTurnDrawPenalty !== undefined && fx.unplayedNextTurnDrawPenalty > 0) {
      items.push({
        text: `If unplayed: −${fx.unplayedNextTurnDrawPenalty} Draw next turn`,
        tone: 'danger',
      });
    }
  }
  if (fx.clearRedactions === true) {
    items.push({
      text: 'Clear Redactions',
      tone: 'evidence',
    });
  }
  if (fx.installPrecedent) {
    const { id, amount, secondaryAmount } = fx.installPrecedent;
    if (id === 'prec_stare_decisis') {
      items.push({ text: `Each turn: +${amount} Evidence`, tone: 'evidence' });
    } else if (id === 'prec_play_to_cameras') {
      items.push({ text: `On Drama rise: +${amount} Jury`, tone: 'drama' });
      if (secondaryAmount) {
        items.push({ text: `+${secondaryAmount} extra Drama`, tone: 'drama' });
      }
    } else if (id === 'prec_standing_objection') {
      items.push({ text: `Each turn: +${amount} Block`, tone: 'block' });
      if (secondaryAmount) {
        items.push({ text: `Keep up to ${secondaryAmount} Block`, tone: 'block' });
      }
    } else if (id === 'prec_contempt_as_art') {
      items.push({ text: `On Sanction: +${amount} Jury & +1 Energy`, tone: 'contempt' });
      items.push({ text: 'Playing a Sanction card draws 1', tone: 'neutral' });
    }
  }
  if (fx.exhaust === true || card.type === 'PRECEDENT') {
    items.push({
      text: 'Exhaust',
      tone: 'neutral',
    });
  }

  return items;
}

export function formatCardEffects(card: AnyCardDefinition): string[] {
  return formatCardEffectItems(card).map((item) => item.text);
}

export interface FormattedUpgradeEffect extends FormattedEffect {
  beforeVal?: string;
  afterVal?: string;
  prefix?: string;
  suffix?: string;
  isChanged?: boolean;
  isNew?: boolean;
}

const FX_VALUE_RE = /^([+\-−]?\d+(?:\.\d+)?[×x]?)\s*(.*)$/;
const FX_PREFIX_NUM_RE =
  /^(Draw|Cool|Take|Break|Keep up to|Each turn:|On Drama rise:|On Sanction:|At \d+\+ Block:|At 100 Drama:|If Blocked:|If Sanctioned:|GOTCHA: Draw)\s+([+\-−]?\d+)(.*)$/;

function splitEffectToken(
  text: string,
): { key: string; prefix?: string; val: string; suffix: string } | null {
  const pref = FX_PREFIX_NUM_RE.exec(text);
  if (pref) {
    return {
      key: `${pref[1]}:${pref[3] ?? ''}`,
      prefix: pref[1]!,
      val: pref[2]!,
      suffix: pref[3] ?? '',
    };
  }
  const lead = FX_VALUE_RE.exec(text);
  if (lead) {
    return {
      key: `lead:${lead[2] ?? ''}`,
      val: lead[1]!,
      suffix: lead[2] ?? '',
    };
  }
  return null;
}

export function formatCardUpgradeEffects(
  base: AnyCardDefinition,
  upgraded: AnyCardDefinition,
): FormattedUpgradeEffect[] {
  const baseItems = formatCardEffectItems(base);
  const upItems = formatCardEffectItems(upgraded);
  const baseByKey = new Map<string, { val: string; text: string }>();
  for (const item of baseItems) {
    const tok = splitEffectToken(item.text);
    baseByKey.set(tok ? tok.key : `raw:${item.text}`, {
      val: tok ? tok.val : item.text,
      text: item.text,
    });
  }

  return upItems.map((item) => {
    const tok = splitEffectToken(item.text);
    if (!tok) {
      return baseByKey.has(`raw:${item.text}`) ? item : { ...item, isNew: true };
    }
    const prev = baseByKey.get(tok.key);
    if (!prev) {
      return { ...item, isNew: true };
    }
    if (prev.val === tok.val) {
      return item;
    }
    return {
      ...item,
      isChanged: true,
      beforeVal: prev.val,
      afterVal: tok.val,
      ...(tok.prefix ? { prefix: `${tok.prefix} ` } : {}),
      suffix: tok.suffix,
    };
  });
}
