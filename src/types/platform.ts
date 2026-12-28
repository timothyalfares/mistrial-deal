export type SfxId =
  | 'card_play'
  | 'gavel'
  | 'block'
  | 'gotcha'
  | 'sanction'
  | 'deal'
  | 'circus'
  | 'crack'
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
  | 'ui_click';

export interface PlaySfxOptions {
  delaySec?: number;
  volumeScale?: number;
}

export interface PlatformService {
  saveRun(serializedState: string): Promise<void>;
  loadRun(): Promise<string | null>;
  clearRun(): Promise<void>;
  saveCareer(serializedCareer: string): Promise<void>;
  loadCareer(): Promise<string | null>;
  playSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void;
  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void;
  hasSeenGuide?(): boolean;
  markGuideSeen?(): void;
}
