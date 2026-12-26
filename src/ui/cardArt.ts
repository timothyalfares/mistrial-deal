import type { AnyCardDefinition } from '../engine/dataLoader';
import type { Archetype } from '../types/cards';

/**
 * Fallback halftone artwork per archetype / card family.
 * Matches existing editorial woodcut illustrations in public/assets/.
 */
const ARCHETYPE_ART: Record<Archetype | 'SANCTION', string> = {
  INVESTIGATOR: '/assets/card_investigator.jpg',
  SHOWMAN: '/assets/card_showman.jpg',
  STONEWALL: '/assets/card_stonewall.jpg',
  CHAOS_GREMLIN: '/assets/card_chaos.jpg',
  SANCTION: '/assets/card_sanction.jpg',
};

/**
 * Optional per-card illustration overrides (for future Gemini-generated card art).
 * Drop assets under public/assets/cards/<cardId>.jpg (or .webp) and register them here.
 */
const CARD_ART_OVERRIDES: Partial<Record<string, string>> = {};

export function getCardArtSrc(card: AnyCardDefinition): string {
  const override = CARD_ART_OVERRIDES[card.id];
  if (override) return override;
  if (!('archetype' in card)) return ARCHETYPE_ART.SANCTION;
  return ARCHETYPE_ART[card.archetype];
}

export function getArchetypeArtSrc(archetype: Archetype | 'SANCTION'): string {
  return ARCHETYPE_ART[archetype];
}
