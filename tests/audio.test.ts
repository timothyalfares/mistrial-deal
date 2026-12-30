import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebPlatformService } from '../src/services/WebPlatformService';
import type { SfxId } from '../src/types/platform';

interface FakeNode {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

function makeFakeAudioParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function createFakeAudioEnv(options?: {
  failConvolver?: boolean;
  failMediaElementSource?: boolean;
  initialState?: string;
}) {
  const listeners = new Map<string, Array<{ fn: EventListener; opts?: AddEventListenerOptions }>>();
  const docListeners = new Map<string, EventListener[]>();
  const ctxStateListeners: EventListener[] = [];

  const oscStarts: number[] = [];
  const bufStarts: number[] = [];
  let resolveResume: (() => void) | null = null;
  let resumeCalls = 0;

  const fakeCtx = {
    state: options?.initialState ?? 'suspended',
    sampleRate: 48000,
    currentTime: 0,
    destination: { connect: vi.fn(), disconnect: vi.fn() } as FakeNode,
    resume: vi.fn(() => {
      resumeCalls++;
      return new Promise<void>((resolve) => {
        resolveResume = () => {
          fakeCtx.state = 'running';
          for (const fn of ctxStateListeners) fn(new Event('statechange'));
          resolve();
        };
      });
    }),
    suspend: vi.fn(() => {
      fakeCtx.state = 'suspended';
      return Promise.resolve();
    }),
    addEventListener: vi.fn((type: string, fn: EventListener) => {
      if (type === 'statechange') ctxStateListeners.push(fn);
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const chs = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (c: number) => chs[c]!,
      };
    }),
    createGain: vi.fn(() => ({
      gain: makeFakeAudioParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: makeFakeAudioParam(1000),
      Q: makeFakeAudioParam(1),
      gain: makeFakeAudioParam(0),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: makeFakeAudioParam(-12),
      knee: makeFakeAudioParam(12),
      ratio: makeFakeAudioParam(4),
      attack: makeFakeAudioParam(0.005),
      release: makeFakeAudioParam(0.1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createConvolver: vi.fn(() => {
      if (options?.failConvolver) throw new Error('Convolver unsupported');
      return {
        normalize: true,
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }),
    createStereoPanner: vi.fn(() => ({
      pan: makeFakeAudioParam(0),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createMediaElementSource: vi.fn(() => {
      if (options?.failMediaElementSource) throw new Error('MediaElementSource unsupported');
      return {
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: makeFakeAudioParam(440),
      detune: makeFakeAudioParam(0),
      onended: null as null | (() => void),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn((t = 0) => oscStarts.push(t)),
      stop: vi.fn(),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      onended: null as null | (() => void),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn((t = 0) => bufStarts.push(t)),
      stop: vi.fn(),
    })),
  };

  const audioSession = { type: 'auto' };
  const storage = new Map<string, string>();
  const fakeWindow = {
    AudioContext: vi.fn(() => fakeCtx),
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    },
    addEventListener: vi.fn((type: string, fn: EventListener, opts?: AddEventListenerOptions) => {
      const list = listeners.get(type) ?? [];
      list.push({ fn, ...(opts ? { opts } : {}) });
      listeners.set(type, list);
    }),
    removeEventListener: vi.fn(),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };

  const fakeDoc = {
    hidden: false,
    addEventListener: vi.fn((type: string, fn: EventListener) => {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    }),
  };

  const fakeNavigator = {
    audioSession,
    vibrate: vi.fn(),
  };

  const audioInstances: Array<{
    src: string;
    loop: boolean;
    preload: string;
    volume: number;
    paused: boolean;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
  }> = [];
  const FakeAudio = vi.fn((src = '') => {
    const el = {
      src,
      loop: false,
      preload: 'none',
      volume: 1,
      paused: true,
      play: vi.fn(() => {
        el.paused = false;
        return Promise.resolve();
      }),
      pause: vi.fn(() => {
        el.paused = true;
      }),
    };
    audioInstances.push(el);
    return el;
  });

  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('document', fakeDoc);
  vi.stubGlobal('navigator', fakeNavigator);
  vi.stubGlobal('Audio', FakeAudio);

  return {
    fakeCtx,
    fakeDoc,
    audioSession,
    audioInstances,
    oscStarts,
    bufStarts,
    listeners,
    docListeners,
    ctxStateListeners,
    getResumeCalls: () => resumeCalls,
    finishResume: async () => {
      resolveResume?.();
      resolveResume = null;
      await Promise.resolve();
      await Promise.resolve();
    },
    dispatchWindow: (type: string) => {
      for (const entry of listeners.get(type) ?? []) {
        entry.fn({ type } as Event);
      }
    },
    dispatchDoc: (type: string) => {
      for (const fn of docListeners.get(type) ?? []) {
        fn({ type } as Event);
      }
    },
  };
}

describe('WebPlatformService iOS audio & SFX reliability', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sets navigator.audioSession.type to playback when unmuted and ambient when muted', () => {
    const env = createFakeAudioEnv();
    const svc = new WebPlatformService();
    expect(env.audioSession.type).toBe('playback');

    svc.setMuted(true);
    expect(env.audioSession.type).toBe('ambient');

    svc.setMuted(false);
    expect(env.audioSession.type).toBe('playback');
  });

  it('registers persistent capture-phase unlock listeners including touchstart', () => {
    const env = createFakeAudioEnv();
    new WebPlatformService();
    for (const ev of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown']) {
      const entries = env.listeners.get(ev) ?? [];
      expect(entries.length).toBeGreaterThan(0);
      expect(entries[0]?.opts?.capture).toBe(true);
    }
  });

  it('queues SFX fired while suspended and flushes them as soon as resume resolves', async () => {
    const env = createFakeAudioEnv({ initialState: 'suspended' });
    const svc = new WebPlatformService();

    svc.playSfx('jury_gain');
    // Silent unlock buffer played synchronously, main tone waits for running state
    expect(env.bufStarts.length).toBe(1);
    expect(env.oscStarts.length).toBe(0);

    await env.finishResume();
    expect(env.oscStarts.length).toBeGreaterThan(0);
  });

  it('re-unlocks after iOS interrupted state on next gesture', async () => {
    const env = createFakeAudioEnv({ initialState: 'suspended' });
    new WebPlatformService();

    env.dispatchWindow('touchstart');
    await env.finishResume();
    expect(env.getResumeCalls()).toBe(1);
    const unlocksBefore = env.bufStarts.length;

    // Simulate iOS interrupting audio (call / background / Siri)
    env.fakeCtx.state = 'interrupted';
    for (const fn of env.ctxStateListeners) fn({ type: 'statechange' } as Event);
    const resumesAfterInterrupt = env.getResumeCalls();

    // User taps again — persistent capture listener re-kicks silent unlock buffer + resume
    env.dispatchWindow('touchend');
    expect(env.bufStarts.length).toBeGreaterThan(unlocksBefore);
    expect(env.getResumeCalls()).toBeGreaterThanOrEqual(resumesAfterInterrupt);
    await env.finishResume();
    expect(env.fakeCtx.state).toBe('running');
  });

  it('reaps stale voice slots even if onended never fires on iOS', async () => {
    const env = createFakeAudioEnv({ initialState: 'running' });
    const svc = new WebPlatformService();
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    for (let i = 0; i < 40; i++) {
      fakeNow += 200;
      env.fakeCtx.currentTime += 1.0;
      svc.playSfx('poise_hit');
    }
    // Never called osc.onended, yet voices still keep playing past MAX_ACTIVE_VOICES (32)
    expect(env.oscStarts.length).toBeGreaterThan(35);
  });

  it('synthesizes all SFX including new courtroom feedback cues and tolerates missing ConvolverNode', () => {
    const env = createFakeAudioEnv({ initialState: 'running', failConvolver: true });
    const svc = new WebPlatformService();

    const sfxIds: SfxId[] = [
      'card_play',
      'card_draw',
      'card_focus',
      'card_arm',
      'error_buzz',
      'gavel',
      'block',
      'block_gain',
      'jury_gain',
      'poise_hit',
      'evidence_gain',
      'drama_up',
      'contempt_up',
      'sweat_cool',
      'juror_flip',
      'sweat_hit',
      'fine_sting',
      'gotcha',
      'sanction',
      'deal',
      'circus',
      'crack',
      'witness_recover',
      'turn_start',
      'trial_won',
      'trial_lost',
      'victory',
      'defeat',
      'tipping_point',
      'boss_twist',
      'breaking_news',
      'draft_pick',
      'notarize',
      'purge',
      'relic_ping',
      'relic_proc',
      'event_good',
      'event_bad',
      'node_enter',
      'modal_open',
      'page_turn',
      'ui_click',
    ];

    for (const id of sfxIds) {
      env.fakeCtx.currentTime += 1.0;
      expect(() => svc.playSfx(id)).not.toThrow();
    }
    expect(env.oscStarts.length + env.bufStarts.length).toBeGreaterThan(sfxIds.length);
  });

  it('starts looping background music on first gesture and routes it through a dedicated GainNode', () => {
    const env = createFakeAudioEnv({ initialState: 'running' });
    new WebPlatformService();

    expect(env.audioInstances).toHaveLength(0);
    env.dispatchWindow('pointerdown');

    expect(env.audioInstances).toHaveLength(1);
    const bgm = env.audioInstances[0]!;
    expect(bgm.src).toContain('audio/the-crooked-docket.m4a');
    expect(bgm.loop).toBe(true);
    expect(bgm.play).toHaveBeenCalledTimes(1);
    expect(bgm.paused).toBe(false);
    expect(env.fakeCtx.createMediaElementSource).toHaveBeenCalledWith(bgm);
  });

  it('pauses background music when muted or hidden and resumes cleanly', async () => {
    vi.useFakeTimers();
    const env = createFakeAudioEnv({ initialState: 'running' });
    const svc = new WebPlatformService();

    env.dispatchWindow('touchstart');
    const bgm = env.audioInstances[0]!;
    expect(bgm.paused).toBe(false);

    svc.setMuted(true);
    vi.advanceTimersByTime(60);
    expect(bgm.pause).toHaveBeenCalledTimes(1);
    expect(bgm.paused).toBe(true);

    svc.setMuted(false);
    expect(bgm.paused).toBe(false);

    env.fakeDoc.hidden = true;
    env.dispatchDoc('visibilitychange');
    expect(bgm.paused).toBe(true);

    env.fakeDoc.hidden = false;
    env.dispatchDoc('visibilitychange');
    await env.finishResume();
    expect(bgm.paused).toBe(false);
  });

  it('falls back to HTMLAudioElement.volume if createMediaElementSource throws', () => {
    const env = createFakeAudioEnv({ initialState: 'running', failMediaElementSource: true });
    new WebPlatformService();

    env.dispatchWindow('click');
    const bgm = env.audioInstances[0]!;
    expect(bgm.paused).toBe(false);
    expect(bgm.volume).toBeGreaterThan(0);
    expect(bgm.volume).toBeLessThan(0.5);
  });
});
