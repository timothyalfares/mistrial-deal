import type { AnyCardDefinition } from '../engine/dataLoader';
import type { CardArchetype } from '../types/cards';
import { resolveAssetUrl } from './assetUrl';

/**
 * Fallback halftone artwork per archetype / card family.
 * Matches existing editorial woodcut illustrations in public/assets/.
 */
const ARCHETYPE_ART: Record<CardArchetype | 'SANCTION', string> = {
  INVESTIGATOR: 'assets/card_investigator.webp',
  SHOWMAN: 'assets/card_showman.webp',
  STONEWALL: 'assets/card_stonewall.webp',
  CHAOS_GREMLIN: 'assets/card_chaos.webp',
  NEUTRAL: 'assets/card_neutral.jpg',
  SANCTION: 'assets/card_sanction.webp',
};

/**
 * Optional per-card illustration overrides (for future Gemini-generated card art).
 * Drop assets under public/assets/cards/<cardId>.jpg (or .webp) and register them here.
 */
const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {
  // Wave 1 — Rare cards
  inv_07: 'assets/cards/inv_07.jpg',
  inv_09: 'assets/cards/inv_09.jpg',
  sho_03: 'assets/cards/sho_03.jpg',
  sho_07: 'assets/cards/sho_07.jpg',
  sto_07: 'assets/cards/sto_07.jpg',
  sto_09: 'assets/cards/sto_09.jpg',
  cha_03: 'assets/cards/cha_03.jpg',
  cha_09: 'assets/cards/cha_09.jpg',
  neu_09: 'assets/cards/neu_09.jpg',
  neu_10: 'assets/cards/neu_10.jpg',
  neu_11: 'assets/cards/neu_11.jpg',
  neu_12: 'assets/cards/neu_12.jpg',
  // Wave 2 — Uncommon cards
  inv_02: 'assets/cards/inv_02.jpg',
  inv_04: 'assets/cards/inv_04.jpg',
  inv_06: 'assets/cards/inv_06.jpg',
  inv_08: 'assets/cards/inv_08.jpg',
  sho_02: 'assets/cards/sho_02.jpg',
  sho_05: 'assets/cards/sho_05.jpg',
  sho_08: 'assets/cards/sho_08.jpg',
  sho_09: 'assets/cards/sho_09.jpg',
  sto_03: 'assets/cards/sto_03.jpg',
  sto_05: 'assets/cards/sto_05.jpg',
  sto_06: 'assets/cards/sto_06.jpg',
  sto_08: 'assets/cards/sto_08.jpg',
  cha_01: 'assets/cards/cha_01.jpg',
  cha_04: 'assets/cards/cha_04.jpg',
  cha_05: 'assets/cards/cha_05.jpg',
  cha_07: 'assets/cards/cha_07.jpg',
  neu_05: 'assets/cards/neu_05.jpg',
  neu_06: 'assets/cards/neu_06.jpg',
  neu_07: 'assets/cards/neu_07.jpg',
  neu_08: 'assets/cards/neu_08.jpg',
  // Wave 3 — Common cards + cha_08 (48/48 complete!)
  inv_01: 'assets/cards/inv_01.jpg',
  inv_03: 'assets/cards/inv_03.jpg',
  inv_05: 'assets/cards/inv_05.jpg',
  sho_01: 'assets/cards/sho_01.jpg',
  sho_04: 'assets/cards/sho_04.jpg',
  sho_06: 'assets/cards/sho_06.jpg',
  sto_01: 'assets/cards/sto_01.jpg',
  sto_02: 'assets/cards/sto_02.jpg',
  sto_04: 'assets/cards/sto_04.jpg',
  cha_02: 'assets/cards/cha_02.jpg',
  cha_06: 'assets/cards/cha_06.jpg',
  cha_08: 'assets/cards/cha_08.jpg',
  neu_01: 'assets/cards/neu_01.jpg',
  neu_02: 'assets/cards/neu_02.jpg',
  neu_03: 'assets/cards/neu_03.jpg',
  neu_04: 'assets/cards/neu_04.jpg',
  // Wave 4 — Act II: Federal Appeals (58/58 + snc_02 complete!)
  inv_10: 'assets/cards/inv_10.jpg',
  inv_11: 'assets/cards/inv_11.jpg',
  sho_10: 'assets/cards/sho_10.jpg',
  sho_11: 'assets/cards/sho_11.jpg',
  sto_10: 'assets/cards/sto_10.jpg',
  sto_11: 'assets/cards/sto_11.jpg',
  cha_10: 'assets/cards/cha_10.jpg',
  cha_11: 'assets/cards/cha_11.jpg',
  neu_13: 'assets/cards/neu_13.jpg',
  neu_14: 'assets/cards/neu_14.jpg',
  snc_02: 'assets/cards/snc_02.jpg',
  // Wave 5 — Second-path archetype expansion (66/66 complete!)
  inv_12: 'assets/cards/inv_12.jpg',
  inv_13: 'assets/cards/inv_13.jpg',
  sho_12: 'assets/cards/sho_12.jpg',
  sho_13: 'assets/cards/sho_13.jpg',
  sto_12: 'assets/cards/sto_12.jpg',
  sto_13: 'assets/cards/sto_13.jpg',
  cha_12: 'assets/cards/cha_12.jpg',
  cha_13: 'assets/cards/cha_13.jpg',
};

export function getCardArtSrc(card: AnyCardDefinition): string {
  const override = CARD_ART_OVERRIDES[card.id];
  if (override) return resolveAssetUrl(override);
  if (!('archetype' in card)) return resolveAssetUrl(ARCHETYPE_ART.SANCTION);
  return resolveAssetUrl(ARCHETYPE_ART[card.archetype]);
}

export function getArchetypeArtSrc(archetype: CardArchetype | 'SANCTION'): string {
  return resolveAssetUrl(ARCHETYPE_ART[archetype]);
}
