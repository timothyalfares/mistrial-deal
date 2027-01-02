export type Archetype = 'INVESTIGATOR' | 'SHOWMAN' | 'STONEWALL' | 'CHAOS_GREMLIN';

/** Card family identifier: either one of the 4 playable archetypes or draftable NEUTRAL cards. */
export type CardArchetype = Archetype | 'NEUTRAL';

export type CardType = 'SETUP' | 'ATTACK' | 'DEFENSE' | 'PAYOFF' | 'PRECEDENT' | 'SANCTION';

export type PrecedentId =
  | 'prec_stare_decisis'
  | 'prec_play_to_cameras'
  | 'prec_standing_objection'
  | 'prec_contempt_as_art';

export interface PrecedentInstallEffect {
  id: PrecedentId;
  amount: number;
  secondaryAmount?: number;
}

export type CardRarity = 'COMMON' | 'UNCOMMON' | 'RARE';

export interface CardEffects {
  evidence?: number;
  jury?: number;
  witness?: number;
  block?: number;
  drama?: number;
  contempt?: number;
  sweat?: number;
  draw?: number;
  energy?: number;
  nextTurnEnergyPenalty?: number;
  exhaust?: boolean;
  gotchaJuryPerEvidence?: number;
  refundEnergyOnGotcha?: number;
  drawOnGotcha?: number;
  bonusAtTotalCircus?: number;
  refundEnergyAtTotalCircus?: number;
  cashOutDrama?: boolean;
  juryFromDramaRatio?: number;
  blockFromDramaRatio?: number;
  sweatCoolFromDramaRatio?: number;
  juryPerSanction?: number;
  witnessPerSanction?: number;
  blockPerSanction?: number;
  refundEnergyIfSanctioned?: number;
  juryFromBlockRatio?: number;
  witnessFromBlockRatio?: number;
  multiplyBlock?: number;
  cashOutBlock?: boolean;
  retainBlockCap?: number;
  retainAllBlock?: boolean;
  juryIfHasBlock?: number;
  witnessIfHasBlock?: number;
  blockThreshold?: number;
  juryIfBlockAtLeast?: number;
  juryIfWitnessCracked?: number;
  dramaThreshold?: number;
  blockIfDramaAtLeast?: number;
  blockIfHoldingSanction?: number;
  unplayedEndOfTurnSweat?: number;
  unplayedEndOfTurnContempt?: number;
  unplayedNextTurnDrawPenalty?: number;
  clearRedactions?: boolean;
  installPrecedent?: PrecedentInstallEffect;
}

export interface CardUpgradeOverride {
  cost?: number;
  effects?: Partial<CardEffects>;
}

export interface CardDefinition {
  id: string;
  name: string;
  archetype: CardArchetype;
  cost: number;
  type: CardType;
  rarity?: CardRarity;
  isGotchaPayoff?: boolean;
  minAct?: 1 | 2;
  effects: CardEffects;
  upgrade?: CardUpgradeOverride;
}

export interface SanctionCardDefinition {
  id: string;
  name: string;
  cost: number;
  type: 'SANCTION';
  effects: CardEffects;
}

export interface CardInstance {
  instanceId: string;
  cardId: string;
  upgraded?: boolean;
  redacted?: boolean;
}

export interface StarterDeckDefinition {
  startingRelicId: string;
  cardIds: string[];
  randomNeutralCommons?: number;
}
