import type { PlatformService } from './PlatformService';

const STORAGE_KEY = 'mistrial_deal_run_v1';
const CAREER_KEY = 'mistrial_deal_career_v1';
const MUTE_KEY = 'mistrial_deal_muted_v1';

export class WebPlatformService implements PlatformService {
  private audioCtx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }

  async saveRun(serializedState: string): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializedState);
    } catch {
      // ignore storage quota errors
    }
  }

  async loadRun(): Promise<string | null> {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async clearRun(): Promise<void> {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  async saveCareer(serializedCareer: string): Promise<void> {
    try {
      window.localStorage.setItem(CAREER_KEY, serializedCareer);
    } catch {
      // ignore storage quota errors
    }
  }

  async loadCareer(): Promise<string | null> {
    try {
      return window.localStorage.getItem(CAREER_KEY);
    } catch {
      return null;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  playSfx(sfxId: string): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    switch (sfxId) {
      case 'card_play':
        this.playTone(ctx, 320, 140, 0.07, 'triangle', 0.08);
        break;
      case 'gavel':
        this.playTone(ctx, 180, 62, 0.14, 'square', 0.11);
        this.playTone(ctx, 90, 48, 0.16, 'triangle', 0.14);
        break;
      case 'gotcha':
        this.playTone(ctx, 392, 523, 0.11, 'sawtooth', 0.09);
        this.playTone(ctx, 523, 784, 0.22, 'triangle', 0.12, 0.08);
        break;
      case 'sanction':
      case 'deal':
        this.playTone(ctx, 140, 46, 0.22, 'sawtooth', 0.13);
        break;
      case 'circus':
        this.playTone(ctx, 300, 660, 0.18, 'sine', 0.09);
        this.playTone(ctx, 660, 440, 0.2, 'triangle', 0.09, 0.12);
        break;
      case 'crack':
        this.playTone(ctx, 740, 180, 0.14, 'square', 0.08);
        break;
      case 'victory':
        this.playTone(ctx, 392, 392, 0.14, 'triangle', 0.1, 0);
        this.playTone(ctx, 494, 494, 0.14, 'triangle', 0.1, 0.1);
        this.playTone(ctx, 587, 587, 0.28, 'triangle', 0.12, 0.2);
        break;
      case 'defeat':
        this.playTone(ctx, 220, 140, 0.25, 'sawtooth', 0.09, 0);
        this.playTone(ctx, 165, 92, 0.35, 'sawtooth', 0.09, 0.18);
        break;
      default:
        break;
    }
  }

  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = type === 'heavy' ? 35 : type === 'medium' ? 18 : 8;
      navigator.vibrate(ms);
    }
  }
}
