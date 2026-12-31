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
      text: `+${fx.juryPerSanction} Jury / Sanction`,
      tone: 'jury',
    });
  }
  if (fx.juryFromBlockRatio !== undefined && fx.juryFromBlockRatio > 0) {
    const pct = `${Number(fx.juryFromBlockRatio.toFixed(2))}×`;
    items.push({
      text: fx.juryFromBlockRatio === 0.5 ? '+½ Blk → Jury' : `+${pct} Blk → Jury`,
      tone: 'jury',
    });
  }
  if (fx.witnessFromBlockRatio !== undefined && fx.witnessFromBlockRatio > 0) {
    const pct = `${Number(fx.witnessFromBlockRatio.toFixed(2))}×`;
    items.push({
      text: `−${pct} Blk → Nerve`,
      tone: 'witness',
    });
  }
  if (fx.juryIfHasBlock !== undefined && fx.juryIfHasBlock > 0) {
    items.push({
      text: `Wall: +${fx.juryIfHasBlock} Jury`,
      tone: 'jury',
    });
  }
  if (fx.witnessIfHasBlock !== undefined && fx.witnessIfHasBlock !== 0) {
    items.push({
      text: `Wall: ${fx.witnessIfHasBlock} Nerve`,
      tone: 'witness',
    });
  }
  if (fx.juryIfBlockAtLeast !== undefined && fx.juryIfBlockAtLeast > 0) {
    items.push({
      text: `Blk ${fx.blockThreshold ?? 0}+: +${fx.juryIfBlockAtLeast} Jury`,
      tone: 'jury',
    });
  }
  if (fx.bonusAtTotalCircus !== undefined && fx.bonusAtTotalCircus > 0) {
    items.push({
      text: `CIRCUS: +${fx.bonusAtTotalCircus} Jury`,
      tone: 'drama',
    });
  }
  if (fx.refundEnergyAtTotalCircus !== undefined && fx.refundEnergyAtTotalCircus > 0) {
    items.push({
      text: `CIRCUS: +${fx.refundEnergyAtTotalCircus} Energy`,
      tone: 'drama',
    });
  }
  if (fx.juryFromDramaRatio !== undefined && fx.juryFromDramaRatio > 0) {
    items.push({
      text: `+1 Jury / ${Math.max(1, Math.round(1 / fx.juryFromDramaRatio))} Drama`,
      tone: 'jury',
    });
  }
  if (fx.blockFromDramaRatio !== undefined && fx.blockFromDramaRatio > 0) {
    items.push({
      text: `+1 Block / ${Math.max(1, Math.round(1 / fx.blockFromDramaRatio))} Drama`,
      tone: 'block',
    });
  }
  if (fx.sweatCoolFromDramaRatio !== undefined && fx.sweatCoolFromDramaRatio > 0) {
    items.push({
      text: `−1 Sweat / ${Math.max(1, Math.round(1 / fx.sweatCoolFromDramaRatio))} Drama`,
      tone: 'jury',
    });
  }
  if (fx.cashOutDrama === true) {
    items.push({
      text: 'Reset Drama → 0',
      tone: 'drama',
    });
  }
  if (fx.block !== undefined && fx.block !== 0) {
    items.push({
      text: `+${fx.block} Block`,
      tone: 'block',
      metric: 'block',
    });
  }
  if (fx.multiplyBlock !== undefined && fx.multiplyBlock > 1) {
    items.push({
      text: fx.multiplyBlock === 2 ? 'Double Block' : `×${fx.multiplyBlock} Block`,
      tone: 'block',
    });
  }
  if (fx.retainAllBlock === true) {
    items.push({
      text: 'Keep all Block',
      tone: 'block',
    });
  } else if (fx.retainBlockCap !== undefined && fx.retainBlockCap > 0) {
    items.push({
      text: `Keep ≤${fx.retainBlockCap} Block`,
      tone: 'block',
    });
  }
  if (fx.cashOutBlock === true) {
    items.push({
      text: 'Reset Block → 0',
      tone: 'danger',
    });
  }
  if (fx.blockPerSanction !== undefined && fx.blockPerSanction !== 0) {
    items.push({
      text: `+${fx.blockPerSanction} Block / Sanction`,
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
  if (fx.witness !== undefined && fx.witness !== 0) {
    items.push({
      text: `${fx.witness} Nerve`,
      tone: 'witness',
      metric: 'witness',
    });
  }
  if (fx.witnessPerSanction !== undefined && fx.witnessPerSanction !== 0) {
    items.push({
      text: `${fx.witnessPerSanction} Witness / Sanction`,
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
      text: fx.sweat > 0 ? `+${fx.sweat} Sweat` : `−${Math.abs(fx.sweat)} Sweat`,
      tone: fx.sweat > 0 ? 'danger' : 'jury',
    });
  }
  if (fx.draw !== undefined && fx.draw > 0) {
    items.push({
      text: `Draw ${fx.draw}`,
      tone: 'neutral',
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
      text: `Next: −${fx.nextTurnEnergyPenalty} Energy`,
      tone: 'danger',
    });
  }
  if (isGotchaPayoff) {
    items.push({
      text: `GOTCHA: +${GOTCHA_JURY_PER_EVIDENCE} Jury/Ev.`,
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
      text: `Sanctioned: +${fx.refundEnergyIfSanctioned} Energy`,
      tone: 'contempt',
    });
  }
  if (fx.unplayedEndOfTurnSweat !== undefined && fx.unplayedEndOfTurnSweat > 0) {
    items.push({
      text: `Hold: +${fx.unplayedEndOfTurnSweat} Sweat`,
      tone: 'danger',
    });
  }
  if (fx.unplayedEndOfTurnContempt !== undefined && fx.unplayedEndOfTurnContempt > 0) {
    items.push({
      text: `Hold: +${fx.unplayedEndOfTurnContempt} Contempt`,
      tone: 'danger',
    });
  }
  if (fx.unplayedNextTurnDrawPenalty !== undefined && fx.unplayedNextTurnDrawPenalty > 0) {
    items.push({
      text: `Hold: −${fx.unplayedNextTurnDrawPenalty} Draw next`,
      tone: 'danger',
    });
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
      items.push({ text: `Ruling: +${amount} Ev / turn`, tone: 'evidence' });
    } else if (id === 'prec_play_to_cameras') {
      items.push({
        text: `Ruling: Drama rise → +${amount} Jury & +${secondaryAmount ?? 0} Drama`,
        tone: 'drama',
      });
    } else if (id === 'prec_standing_objection') {
      items.push({
        text: `Ruling: +${amount} Blk/t & keep ≤${secondaryAmount ?? 0}`,
        tone: 'block',
      });
    } else if (id === 'prec_contempt_as_art') {
      items.push({
        text: `Ruling: Sanction → +1E & +${amount} Jury; Curse draws 1`,
        tone: 'contempt',
      });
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
const FX_PREFIX_NUM_RE = /^(Draw|Cool)\s+(\d+)(.*)$/;

function splitEffectToken(text: string): { key: string; prefix?: string; val: string; suffix: string } | null {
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
    baseByKey.set(tok ? tok.key : `raw:${item.text}`, { val: tok ? tok.val : item.text, text: item.text });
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
