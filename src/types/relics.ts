import type { Archetype } from './cards';

export interface RelicDefinition {
  id: string;
  name: string;
  effect: string;
  archetype?: Archetype;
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
  | 'rel_20';
