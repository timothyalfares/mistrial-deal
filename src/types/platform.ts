export interface PlatformService {
  saveRun(serializedState: string): Promise<void>;
  loadRun(): Promise<string | null>;
  clearRun(): Promise<void>;
  saveCareer(serializedCareer: string): Promise<void>;
  loadCareer(): Promise<string | null>;
  playSfx(sfxId: string): void;
  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void;
}
