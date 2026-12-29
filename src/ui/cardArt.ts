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
const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {};

export function getCardArtSrc(card: AnyCardDefinition): string {
  const override = CARD_ART_OVERRIDES[card.id];
  if (override) return resolveAssetUrl(override);
  if (!('archetype' in card)) return resolveAssetUrl(ARCHETYPE_ART.SANCTION);
  return resolveAssetUrl(ARCHETYPE_ART[card.archetype]);
}

export function getArchetypeArtSrc(archetype: CardArchetype | 'SANCTION'): string {
  return resolveAssetUrl(ARCHETYPE_ART[archetype]);
}
