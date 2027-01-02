import type { Archetype } from '../types/cards';

export type SfxId =
  | 'card_play'
  | 'card_draw'
  | 'card_focus'
  | 'card_arm'
  | 'error_buzz'
  | 'gavel'
  | 'block'
  | 'block_gain'
  | 'jury_gain'
  | 'poise_hit'
  | 'evidence_gain'
  | 'drama_up'
  | 'contempt_up'
  | 'sweat_cool'
  | 'juror_flip'
  | 'sweat_hit'
  | 'fine_sting'
  | 'gotcha'
  | 'sanction'
  | 'deal'
  | 'circus'
  | 'crack'
  | 'witness_recover'
  | 'turn_start'
  | 'trial_won'
  | 'trial_lost'
  | 'victory'
  | 'defeat'
  | 'tipping_point'
  | 'boss_twist'
  | 'breaking_news'
  | 'draft_pick'
  | 'notarize'
  | 'purge'
  | 'relic_ping'
  | 'relic_proc'
  | 'event_good'
  | 'event_bad'
  | 'node_enter'
  | 'modal_open'
  | 'page_turn'
  | 'ui_click';

export interface PlaySfxOptions {
  delaySec?: number;
  volumeScale?: number;
  pitchScale?: number;
  pan?: number;
}

export interface Act2Entitlement {
  unlocked: boolean;
  mode: 'included' | 'demo_locked' | 'purchasable' | 'owned';
  canUseAccessCode?: boolean;
  priceLabel?: string;
}

export interface PlatformService {
  saveRun(serializedState: string): Promise<boolean>;
  loadRun(): Promise<string | null>;
  clearRun(): Promise<boolean>;
  saveCareer(serializedCareer: string): Promise<boolean>;
  loadCareer(): Promise<string | null>;
  playSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void;
  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void;
  hasSeenGuide?(): boolean;
  markGuideSeen?(): void;
  hasSeenArchetypeTip?(archetype: Archetype): boolean;
  markArchetypeTipSeen?(archetype: Archetype): void;
  getAct2Entitlement?(): Act2Entitlement;
  hasAct2AccessCodeUnlock?(): boolean;
  setAct2AccessCodeUnlock?(unlocked: boolean): void;
}
