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
    items.push({
      text: fx.juryFromBlockRatio === 0.5 ? '+½ Block as Jury' : `+${fx.juryFromBlockRatio}× Block as Jury`,
      tone: 'jury',
    });
  }
  if (fx.bonusAtTotalCircus !== undefined && fx.bonusAtTotalCircus > 0) {
    items.push({
      text: `+${fx.bonusAtTotalCircus} Jury at CIRCUS`,
      tone: 'drama',
    });
  }
  if (fx.refundEnergyAtTotalCircus !== undefined && fx.refundEnergyAtTotalCircus > 0) {
    items.push({
      text: `+${fx.refundEnergyAtTotalCircus} Energy at CIRCUS`,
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
      text: `Cool 1 Sweat / ${Math.max(1, Math.round(1 / fx.sweatCoolFromDramaRatio))} Drama`,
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
      text: `${fx.witness} Witness Nerve`,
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
      text: fx.sweat > 0 ? `+${fx.sweat} Sweat` : `Cool ${Math.abs(fx.sweat)} Sweat`,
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
      text: `Next Turn: −${fx.nextTurnEnergyPenalty} Energy`,
      tone: 'danger',
    });
  }
  if (isGotchaPayoff) {
    items.push({
      text: 'GOTCHA: Spend all Ev.',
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
      text: `+${fx.refundEnergyIfSanctioned} Energy if Sanctioned`,
      tone: 'contempt',
    });
  }
  if (fx.unplayedEndOfTurnSweat !== undefined && fx.unplayedEndOfTurnSweat > 0) {
    items.push({
      text: `Unplayed: +${fx.unplayedEndOfTurnSweat} Sweat`,
      tone: 'danger',
    });
  }
  if (fx.exhaust === true) {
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
