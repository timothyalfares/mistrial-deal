import type { Archetype } from './cards';

export type RelicTier = 'STANDARD' | 'BOSS';

export interface RelicDefinition {
  id: string;
  name: string;
  effect: string;
  archetype?: Archetype;
  tier?: RelicTier;
}

export type RelicId =
  | 'rel_01'
  | 'rel_02'
  | 'rel_03'
  | 'rel_04'
  | 'rel_05'
  | 'rel_06'
  | 'rel_07'
  | 'rel_08'
  | 'rel_09'
  | 'rel_10'
  | 'rel_11'
  | 'rel_12'
  | 'rel_13'
  | 'rel_14'
  | 'rel_15'
  | 'rel_16'
  | 'rel_17'
  | 'rel_18'
  | 'rel_19'
  | 'rel_20'
  | 'rel_21'
  | 'rel_22'
  | 'rel_23'
  | 'rel_24'
  | 'rel_boss_01'
  | 'rel_boss_02'
  | 'rel_boss_03'
  | 'rel_boss_04'
  | 'rel_boss_05';
