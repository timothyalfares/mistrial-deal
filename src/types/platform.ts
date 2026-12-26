export interface PlatformService {
  saveRun(serializedState: string): Promise<void>;
  loadRun(): Promise<string | null>;
  clearRun(): Promise<void>;
  playSfx(sfxId: string): void;
  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void;
}
