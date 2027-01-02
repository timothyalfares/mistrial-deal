import type { Archetype } from '../types/cards';
import type { Act2Entitlement, PlatformService, PlaySfxOptions, SfxId } from '../types/platform';
import { getBuildEdition, hasAct2AccessCodeConfigured } from '../engine/edition';

const STORAGE_KEY = 'mistrial_deal_run_v1';
const CAREER_KEY = 'mistrial_deal_career_v1';
const MUTE_KEY = 'mistrial_deal_muted_v1';
const GUIDE_KEY = 'mistrial_deal_guide_seen_v1';
const ACT2_CODE_KEY = 'mistrial_deal_act2_code_v1';

const MASTER_GAIN_LEVEL = 0.46;
const BGM_GAIN_LEVEL = 0.22;
const BGM_TRACK_PATH = 'audio/the-crooked-docket.m4a';
const MAX_ACTIVE_VOICES = 32;
const PENDING_SFX_MAX = 4;
const PENDING_SFX_TTL_MS = 320;

const SAMPLE_NAMES = [
  'card-place-1',
  'card-place-2',
  'card-place-3',
  'card-slide-1',
  'card-slide-2',
  'card-slide-3',
  'card-slide-5',
  'card-slide-6',
  'card-shove-1',
  'card-shove-2',
  'card-shuffle',
  'card-fan-1',
  'cards-pack-take-out-1',
  'cards-pack-open-1',
  'chip-lay-1',
  'chip-lay-3',
  'chips-collide-1',
  'chips-stack-1',
] as const;

type SampleName = (typeof SAMPLE_NAMES)[number];

function resolveAssetPath(path: string): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL(path, document.baseURI).href;
  }
  return `./${path}`;
}

function resolveSfxUrl(name: SampleName): string {
  return resolveAssetPath(`sfx/${name}.m4a`);
}

function resolveBgmUrl(): string {
  return resolveAssetPath(BGM_TRACK_PATH);
}

const SFX_COOLDOWN_MS: Partial<Record<string, number>> = {
  ui_click: 28,
  card_focus: 40,
  card_arm: 55,
  relic_proc: 70,
  error_buzz: 100,
  page_turn: 60,
  jury_gain: 55,
  poise_hit: 55,
  evidence_gain: 55,
  block_gain: 55,
  drama_up: 65,
  contempt_up: 65,
  sweat_cool: 70,
  juror_flip: 70,
};

interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
  dry: GainNode;
  wet: GainNode;
  whiteNoise: AudioBuffer;
  pinkNoise: AudioBuffer;
  silentUnlock: AudioBuffer;
}

interface PendingSfx {
  sfxId: SfxId | string;
  options: PlaySfxOptions | undefined;
  enqueuedAtMs: number;
}

interface AudioSessionLike {
  type: string;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function jitter(value: number, pct = 0.05): number {
  return value * (1 + (Math.random() * 2 - 1) * pct);
}

/** Deterministic PRNG (Mulberry32) so courtroom oak acoustics stay consistent across sessions. */
function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getAudioSession(): AudioSessionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { audioSession?: AudioSessionLike };
  return nav.audioSession && typeof nav.audioSession.type === 'string'
    ? nav.audioSession
    : null;
}

function createWhiteNoiseBuffer(ctx: AudioContext, durationSec = 1.0): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 1.0): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22;
  }
  return buffer;
}

/**
 * Deterministic procedural oak-courtroom impulse response (0.34s, LP ~3kHz, 7ms pre-delay).
 * Used with `convolver.normalize = false` for predictable wet level across sessions.
 */
function createRoomImpulseBuffer(ctx: AudioContext): AudioBuffer {
  const rng = makeSeededRng(0x4d495354);
  const durationSec = 0.34;
  const preDelaySamples = Math.floor(ctx.sampleRate * 0.007);
  const length = Math.max(preDelaySamples + 1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const decay = Math.pow(1 - t, 2.7);
      const n = (rng() * 2 - 1) * decay;
      lp = lp * 0.62 + n * 0.38;
      data[i] = lp * 0.36;
    }
  }
  return buffer;
}

export class WebPlatformService implements PlatformService {
  private graph: AudioGraph | null = null;
  private muted = false;
  private unlockBound = false;
  private visibilityBound = false;
  private iosHardwareUnlocked = false;
  private suspendTimer: number | null = null;
  private voiceEndTimes: number[] = [];
  private lastPlayedMs = new Map<string, number>();
  private pendingSfx: PendingSfx[] = [];
  private resumeInFlight = false;
  private sampleBuffers = new Map<SampleName, AudioBuffer>();
  private samplesPreloaded = false;
  private bgmEl: HTMLAudioElement | null = null;
  private bgmGain: GainNode | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmPauseTimer: number | null = null;
  private bgmActivated = false;

  constructor() {
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
    this.syncAudioSession();
    this.bindGestureUnlock();
    this.bindVisibilityLifecycle();
  }

  private syncAudioSession(): void {
    try {
      const session = getAudioSession();
      if (!session) return;
      // On iOS 16.4+ Safari / WKWebView, 'playback' bypasses the physical Ring/Silent switch.
      const desired = this.muted ? 'ambient' : 'playback';
      if (session.type !== desired) {
        session.type = desired;
      }
    } catch {
      // ignore unsupported or restricted audioSession implementations
    }
  }

  private kickSilentUnlockBuffer(g: AudioGraph): void {
    try {
      const src = g.ctx.createBufferSource();
      src.buffer = g.silentUnlock;
      src.connect(g.ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(0);
    } catch {
      // ignore hardware unlock errors
    }
  }

  private requestResume(g: AudioGraph, fromUserGesture: boolean): void {
    this.syncAudioSession();
    if (fromUserGesture && !this.iosHardwareUnlocked) {
      this.kickSilentUnlockBuffer(g);
    }
    const ctxState = g.ctx.state as string;
    if (ctxState === 'running') {
      if (fromUserGesture) this.iosHardwareUnlocked = true;
      this.flushPendingSfx();
      if (this.bgmActivated && !this.muted) this.startBgm(g);
      return;
    }
    if (this.resumeInFlight && !fromUserGesture) return;
    this.resumeInFlight = true;
    try {
      const res = g.ctx.resume();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            this.resumeInFlight = false;
            if ((g.ctx.state as string) === 'running') {
              if (fromUserGesture) this.iosHardwareUnlocked = true;
              this.flushPendingSfx();
              if (this.bgmActivated && !this.muted) this.startBgm(g);
            }
          })
          .catch(() => {
            this.resumeInFlight = false;
          });
      } else {
        this.resumeInFlight = false;
      }
    } catch {
      this.resumeInFlight = false;
    }
  }

  private enqueuePendingSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void {
    const t = nowMs();
    this.pendingSfx = this.pendingSfx.filter((p) => t - p.enqueuedAtMs <= PENDING_SFX_TTL_MS);
    if (this.pendingSfx.length >= PENDING_SFX_MAX) {
      this.pendingSfx.shift();
    }
    this.pendingSfx.push({ sfxId, options, enqueuedAtMs: t });
  }

  private flushPendingSfx(): void {
    if (this.pendingSfx.length === 0) return;
    const g = this.graph;
    if (!g || this.muted || (g.ctx.state as string) !== 'running') return;
    const t = nowMs();
    const queue = this.pendingSfx;
    this.pendingSfx = [];
    for (const item of queue) {
      if (t - item.enqueuedAtMs <= PENDING_SFX_TTL_MS) {
        this.dispatchSfx(g, item.sfxId, item.options);
      }
    }
  }

  private bindVisibilityLifecycle(): void {
    if (this.visibilityBound || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }
    this.visibilityBound = true;

    const tryWake = () => {
      if (this.muted || document.hidden) return;
      this.syncAudioSession();
      const g = this.graph;
      if (!g) return;
      const state = g.ctx.state as string;
      if (state === 'suspended' || state === 'interrupted') {
        this.iosHardwareUnlocked = false;
        this.requestResume(g, false);
      } else if (state === 'running' && this.bgmActivated) {
        this.startBgm(g);
      }
    };

    document.addEventListener('visibilitychange', () => {
      const g = this.graph;
      if (!g) return;
      if (document.hidden) {
        this.iosHardwareUnlocked = false;
        this.pendingSfx = [];
        this.pauseBgm(true);
        if (g.ctx.state === 'running') {
          void g.ctx.suspend().catch(() => {});
        }
      } else {
        tryWake();
      }
    });

    window.addEventListener('pageshow', tryWake);
    window.addEventListener('focus', tryWake);
  }

  private bindGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    // Keep persistent capture-phase listeners so:
    // 1) stopPropagation() in child components (e.g. MobileCardHand pointerdown) never blocks unlock.
    // 2) After iOS interrupts audio (backgrounding, lock screen, call, Siri), the next tap re-unlocks.
    const events = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'] as const;
    const unlock = () => {
      if (this.muted) return;
      this.syncAudioSession();
      const existing = this.graph;
      if (
        existing &&
        (existing.ctx.state as string) === 'running' &&
        this.iosHardwareUnlocked &&
        this.bgmActivated &&
        (!this.bgmEl || !this.bgmEl.paused)
      ) {
        return;
      }
      // getGraph(true) creates the graph (if needed) and triggers a single resume + silent unlock kick.
      const g = this.getGraph(true);
      if (g) {
        this.startBgm(g);
      }
    };
    for (const ev of events) {
      window.addEventListener(ev, unlock, { capture: true, passive: true });
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    this.syncAudioSession();
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (next) {
      this.pendingSfx = [];
      this.iosHardwareUnlocked = false;
      this.pauseBgm(false);
      if (this.graph) {
        const { ctx, master } = this.graph;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
        this.suspendTimer = window.setTimeout(() => {
          this.suspendTimer = null;
          if (this.muted && this.graph?.ctx.state === 'running') {
            void this.graph.ctx.suspend().catch(() => {});
          }
        }, 48);
      }
    } else {
      const g = this.getGraph(true);
      if (g) {
        this.voiceEndTimes = [];
        g.master.gain.cancelScheduledValues(g.ctx.currentTime);
        g.master.gain.setTargetAtTime(MASTER_GAIN_LEVEL, g.ctx.currentTime, 0.01);
        this.startBgm(g);
      }
    }
    try {
      window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
  }

  async saveRun(serializedState: string): Promise<boolean> {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializedState);
      return true;
    } catch {
      return false;
    }
  }

  async loadRun(): Promise<string | null> {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async clearRun(): Promise<boolean> {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  async saveCareer(serializedCareer: string): Promise<boolean> {
    try {
      window.localStorage.setItem(CAREER_KEY, serializedCareer);
      return true;
    } catch {
      return false;
    }
  }

  async loadCareer(): Promise<string | null> {
    try {
      return window.localStorage.getItem(CAREER_KEY);
    } catch {
      return null;
    }
  }

  private getGraph(fromUserGesture = false): AudioGraph | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    if (!this.graph) {
      try {
        this.syncAudioSession();
        const ctx = new AudioCtor();

        // Warm presence lift so phone speakers stay crisp and punchy without low-end mud
        const presence = ctx.createBiquadFilter();
        presence.type = 'highshelf';
        presence.frequency.value = 1550;
        presence.gain.value = 2.6;

        // Glue compressor (transient cohesion) -> brickwall limiter -> master gain
        const glue = ctx.createDynamicsCompressor();
        glue.threshold.value = -14;
        glue.knee.value = 12;
        glue.ratio.value = 3.0;
        glue.attack.value = 0.005;
        glue.release.value = 0.13;

        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -1.5;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.001;
        limiter.release.value = 0.05;

        const master = ctx.createGain();
        master.gain.value = MASTER_GAIN_LEVEL;

        const dry = ctx.createGain();
        dry.gain.value = 1;

        const wet = ctx.createGain();
        wet.gain.value = 1;

        dry.connect(presence);

        // Guard ConvolverNode creation so constrained WebViews still get full dry SFX
        try {
          const wetHpf = ctx.createBiquadFilter();
          wetHpf.type = 'highpass';
          wetHpf.frequency.value = 260;
          wetHpf.Q.value = 0.7;

          const convolver = ctx.createConvolver();
          convolver.normalize = false;
          convolver.buffer = createRoomImpulseBuffer(ctx);

          const wetLpf = ctx.createBiquadFilter();
          wetLpf.type = 'lowpass';
          wetLpf.frequency.value = 4600;
          wetLpf.Q.value = 0.7;

          wet.connect(wetHpf);
          wetHpf.connect(convolver);
          convolver.connect(wetLpf);
          wetLpf.connect(presence);
        } catch {
          wet.connect(presence);
        }

        presence.connect(glue);
        glue.connect(limiter);
        limiter.connect(master);
        master.connect(ctx.destination);

        if (typeof ctx.addEventListener === 'function') {
          ctx.addEventListener('statechange', () => {
            const s = ctx.state as string;
            if (s === 'running') {
              this.flushPendingSfx();
              if (this.bgmActivated && !this.muted) this.startBgm(this.graph!);
            } else if (s === 'suspended' || s === 'interrupted') {
              this.iosHardwareUnlocked = false;
              if (!this.muted && typeof document !== 'undefined' && !document.hidden && s === 'interrupted') {
                this.requestResume(this.graph!, false);
              }
            }
          });
        }

        this.graph = {
          ctx,
          master,
          dry,
          wet,
          whiteNoise: createWhiteNoiseBuffer(ctx, 1.0),
          pinkNoise: createPinkNoiseBuffer(ctx, 1.0),
          silentUnlock: ctx.createBuffer(1, 1, Math.min(48000, Math.max(8000, ctx.sampleRate))),
        };
        this.preloadSamples(ctx);
      } catch {
        return null;
      }
    }

    const ctxState = this.graph.ctx.state as string;
    if (ctxState === 'suspended' || ctxState === 'interrupted') {
      this.requestResume(this.graph, fromUserGesture);
    } else if (fromUserGesture && !this.iosHardwareUnlocked) {
      this.kickSilentUnlockBuffer(this.graph);
      this.iosHardwareUnlocked = true;
    }
    return this.graph;
  }

  private ensureBgm(g: AudioGraph): HTMLAudioElement | null {
    if (this.bgmEl) return this.bgmEl;
    if (typeof Audio !== 'function') return null;
    try {
      const el = new Audio(resolveBgmUrl());
      el.loop = true;
      el.preload = 'auto';

      // Route through Web Audio GainNode so volume and fades work on iOS Safari / WKWebView,
      // bypassing the SFX compressor and courtroom reverb bus so music stays warm and clean.
      if (typeof g.ctx.createMediaElementSource === 'function' && !this.bgmSource) {
        try {
          const gain = g.ctx.createGain();
          gain.gain.value = 0;
          const source = g.ctx.createMediaElementSource(el);
          source.connect(gain);
          gain.connect(g.ctx.destination);
          el.volume = 1;
          this.bgmSource = source;
          this.bgmGain = gain;
        } catch {
          el.volume = BGM_GAIN_LEVEL;
        }
      } else {
        el.volume = BGM_GAIN_LEVEL;
      }

      this.bgmEl = el;
      return el;
    } catch {
      return null;
    }
  }

  private startBgm(g: AudioGraph): void {
    if (this.muted || (typeof document !== 'undefined' && document.hidden)) return;
    const el = this.ensureBgm(g);
    if (!el) return;
    if (this.bgmPauseTimer !== null) {
      window.clearTimeout(this.bgmPauseTimer);
      this.bgmPauseTimer = null;
    }
    this.bgmActivated = true;
    if (this.bgmGain) {
      const { ctx } = g;
      this.bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      this.bgmGain.gain.setTargetAtTime(BGM_GAIN_LEVEL, ctx.currentTime, 0.35);
    } else {
      el.volume = BGM_GAIN_LEVEL;
    }
    if (el.paused) {
      try {
        const res = el.play();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Autoplay blocked or interrupted — next user gesture retries.
          });
        }
      } catch {
        // ignore playback errors in constrained WebViews
      }
    }
  }

  private pauseBgm(immediate: boolean): void {
    if (this.bgmPauseTimer !== null) {
      window.clearTimeout(this.bgmPauseTimer);
      this.bgmPauseTimer = null;
    }
    const el = this.bgmEl;
    if (!el) return;
    if (this.bgmGain && this.graph) {
      const { ctx } = this.graph;
      this.bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      if (immediate) {
        this.bgmGain.gain.setValueAtTime(0, ctx.currentTime);
      } else {
        this.bgmGain.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      }
    }
    if (immediate) {
      try {
        el.pause();
      } catch {
        // ignore
      }
    } else {
      this.bgmPauseTimer = window.setTimeout(() => {
        this.bgmPauseTimer = null;
        if (this.muted || (typeof document !== 'undefined' && document.hidden)) {
          try {
            el.pause();
          } catch {
            // ignore
          }
        }
      }, 55);
    }
  }

  private reserveVoice(ctx: AudioContext, endTimeSec: number): boolean {
    const t = ctx.currentTime;
    // Reap finished voices by scheduled end time so skipped `onended` callbacks on iOS never leak slots.
    if (this.voiceEndTimes.length > 0) {
      let write = 0;
      for (let i = 0; i < this.voiceEndTimes.length; i++) {
        const end = this.voiceEndTimes[i]!;
        if (end > t) {
          this.voiceEndTimes[write++] = end;
        }
      }
      this.voiceEndTimes.length = write;
    }
    if (this.voiceEndTimes.length >= MAX_ACTIVE_VOICES) return false;
    this.voiceEndTimes.push(endTimeSec);
    return true;
  }

  private route(
    g: AudioGraph,
    node: AudioNode,
    wetMix: number,
    pan = 0,
  ): { cleanup: () => void } {
    const cleanups: AudioNode[] = [];
    let out: AudioNode = node;

    if (pan !== 0 && typeof g.ctx.createStereoPanner === 'function') {
      const panner = g.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      out.connect(panner);
      out = panner;
      cleanups.push(panner);
    }

    if (wetMix <= 0.04) {
      out.connect(g.dry);
      return {
        cleanup: () => {
          for (const n of cleanups) n.disconnect();
        },
      };
    }

    const dryGain = g.ctx.createGain();
    dryGain.gain.value = Math.max(0.76, Math.cos(wetMix * Math.PI * 0.35));
    out.connect(dryGain);
    dryGain.connect(g.dry);
    cleanups.push(dryGain);

    const wetGain = g.ctx.createGain();
    wetGain.gain.value = wetMix;
    out.connect(wetGain);
    wetGain.connect(g.wet);
    cleanups.push(wetGain);

    return {
      cleanup: () => {
        for (const n of cleanups) n.disconnect();
      },
    };
  }

  private preloadSamples(ctx: AudioContext): void {
    if (this.samplesPreloaded) return;
    if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
    this.samplesPreloaded = true;
    for (const name of SAMPLE_NAMES) {
      const url = resolveSfxUrl(name);
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((data) => {
          if (!data) return null;
          return new Promise<AudioBuffer | null>((resolve) => {
            try {
              const maybePromise = ctx.decodeAudioData(
                data,
                (buf) => resolve(buf),
                () => resolve(null),
              );
              if (maybePromise && typeof maybePromise.then === 'function') {
                maybePromise.then((buf) => resolve(buf)).catch(() => resolve(null));
              }
            } catch {
              resolve(null);
            }
          });
        })
        .then((buffer) => {
          if (buffer) this.sampleBuffers.set(name, buffer);
        })
        .catch(() => {
          // Graceful fallback to procedural Web Audio synth
        });
    }
  }

  private playSample(
    g: AudioGraph,
    names: readonly SampleName[],
    params: {
      volume: number;
      rate?: number;
      delay?: number;
      wet?: number;
      pan?: number;
    },
  ): boolean {
    const loaded = names.filter((n) => this.sampleBuffers.has(n));
    if (loaded.length === 0) return false;
    const pick = loaded[Math.floor(Math.random() * loaded.length)]!;
    const buffer = this.sampleBuffers.get(pick);
    if (!buffer) return false;

    const { ctx } = g;
    const rate = Math.max(0.5, Math.min(2, params.rate ?? 1));
    const start = ctx.currentTime + (params.delay ?? 0);
    const dur = buffer.duration / rate;
    if (!this.reserveVoice(ctx, start + dur + 0.03)) return false;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if ('playbackRate' in src && src.playbackRate) {
      src.playbackRate.value = rate;
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(params.volume, start);

    src.connect(env);
    const { cleanup } = this.route(g, env, params.wet ?? 0.08, params.pan ?? 0);
    src.onended = () => {
      src.disconnect();
      env.disconnect();
      cleanup();
    };
    src.start(start);
    return true;
  }

  private playTone(
    g: AudioGraph,
    params: {
      startFreq: number;
      endFreq: number;
      duration: number;
      type: OscillatorType;
      volume: number;
      delay?: number;
      attack?: number;
      filterType?: BiquadFilterType;
      filterFreq?: number;
      filterEndFreq?: number;
      filterQ?: number;
      wet?: number;
      detuneCents?: number;
      pan?: number;
    },
  ): void {
    const { ctx } = g;
    const start = ctx.currentTime + (params.delay ?? 0);
    const attack = Math.min(params.attack ?? 0.003, params.duration * 0.45);
    const end = start + Math.max(0.012, params.duration);
    if (!this.reserveVoice(ctx, end + 0.02)) return;

    const osc = ctx.createOscillator();
    osc.type = params.type;
    osc.frequency.setValueAtTime(Math.max(24, params.startFreq), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, params.endFreq), end);
    if (params.detuneCents !== undefined) {
      osc.detune.value = params.detuneCents;
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(params.volume, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0008, end);
    env.gain.linearRampToValueAtTime(0, end + 0.008);

    let filter: BiquadFilterNode | null = null;
    if (params.filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = params.filterType;
      filter.Q.value = params.filterQ ?? 1.2;
      filter.frequency.setValueAtTime(params.filterFreq ?? 1800, start);
      if (params.filterEndFreq !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, params.filterEndFreq), end);
      }
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    const { cleanup } = this.route(g, env, params.wet ?? 0.1, params.pan ?? 0);
    osc.onended = () => {
      osc.disconnect();
      filter?.disconnect();
      env.disconnect();
      cleanup();
    };
    osc.start(start);
    osc.stop(end + 0.012);
  }

  private playNoise(
    g: AudioGraph,
    params: {
      kind?: 'white' | 'pink';
      duration: number;
      volume: number;
      delay?: number;
      attack?: number;
      filterType: BiquadFilterType;
      filterFreq: number;
      filterEndFreq?: number;
      filterQ?: number;
      wet?: number;
      pan?: number;
    },
  ): void {
    const { ctx } = g;
    const start = ctx.currentTime + (params.delay ?? 0);
    const attack = Math.min(params.attack ?? 0.002, params.duration * 0.45);
    const end = start + Math.max(0.01, params.duration);
    if (!this.reserveVoice(ctx, end + 0.02)) return;

    const src = ctx.createBufferSource();
    src.buffer = params.kind === 'pink' ? g.pinkNoise : g.whiteNoise;
    const maxOffset = Math.max(0, src.buffer.duration - params.duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const filter = ctx.createBiquadFilter();
    filter.type = params.filterType;
    filter.Q.value = params.filterQ ?? 1.5;
    filter.frequency.setValueAtTime(params.filterFreq, start);
    if (params.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, params.filterEndFreq), end);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(params.volume, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0008, end);
    env.gain.linearRampToValueAtTime(0, end + 0.006);

    src.connect(filter);
    filter.connect(env);
    const { cleanup } = this.route(g, env, params.wet ?? 0.06, params.pan ?? 0);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      env.disconnect();
      cleanup();
    };
    src.start(start, offset, params.duration + 0.012);
    src.stop(end + 0.014);
  }

  private playGavel(g: AudioGraph, baseDelay: number, vol: number, pitchScale = 1, pan = 0): void {
    // 1. Crisp hardwood crack transient (cuts through phone speakers!)
    this.playNoise(g, {
      kind: 'white',
      duration: 0.026,
      volume: 0.28 * vol,
      delay: baseDelay,
      filterType: 'bandpass',
      filterFreq: jitter(2500 * pitchScale, 0.07),
      filterQ: 2.0,
      wet: 0.16,
      pan,
    });
    // 2. Oak sound-block knock + upper wood harmonic
    this.playTone(g, {
      startFreq: jitter(480 * pitchScale, 0.05),
      endFreq: 205 * pitchScale,
      duration: 0.095,
      type: 'triangle',
      volume: 0.21 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 1850,
      wet: 0.18,
      pan,
    });
    this.playTone(g, {
      startFreq: jitter(940 * pitchScale, 0.06),
      endFreq: 520 * pitchScale,
      duration: 0.045,
      type: 'triangle',
      volume: 0.095 * vol,
      delay: baseDelay,
      wet: 0.16,
      pan,
    });
    this.playTone(g, {
      startFreq: 295 * pitchScale,
      endFreq: 145 * pitchScale,
      duration: 0.085,
      type: 'square',
      volume: 0.07 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 1150,
      wet: 0.16,
      pan,
    });
    // 3. Bench sub thud (kept nearly dry for punch)
    this.playTone(g, {
      startFreq: 126 * pitchScale,
      endFreq: 48 * pitchScale,
      duration: 0.16,
      type: 'sine',
      volume: 0.22 * vol,
      delay: baseDelay,
      wet: 0.04,
      pan,
    });
  }

  playSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void {
    if (this.muted) return;

    const cooldown = SFX_COOLDOWN_MS[sfxId];
    if (cooldown !== undefined) {
      const now = nowMs();
      const prev = this.lastPlayedMs.get(sfxId) ?? -Infinity;
      if (now - prev < cooldown) return;
      this.lastPlayedMs.set(sfxId, now);
    }

    const g = this.getGraph(true);
    if (!g) return;

    if ((g.ctx.state as string) !== 'running') {
      // Queue briefly so the first tap / post-background tap plays as soon as resume() settles.
      // getGraph(true) already initiated requestResume() with the silent unlock buffer.
      this.enqueuePendingSfx(sfxId, options);
      return;
    }

    this.dispatchSfx(g, sfxId, options);
  }

  private dispatchSfx(g: AudioGraph, sfxId: SfxId | string, options?: PlaySfxOptions): void {
    const d = options?.delaySec ?? 0;
    const v = options?.volumeScale ?? 1;
    const p = options?.pitchScale ?? 1;
    const pan = options?.pan ?? 0;

    switch (sfxId) {
      case 'card_play':
        if (
          this.playSample(g, ['card-place-1', 'card-place-2', 'card-place-3'], {
            volume: 0.9 * v,
            rate: jitter(p, 0.06),
            delay: d,
            wet: 0.08,
            pan,
          })
        ) {
          break;
        }
        // Crisp cardstock flick + snappy courtroom desk slap (synth fallback)
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.022,
          volume: 0.13 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(1650 * p, 0.08),
          filterEndFreq: 2600 * p,
          filterQ: 1.3,
          wet: 0.04,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.032,
          volume: 0.24 * v,
          delay: d + 0.008,
          filterType: 'bandpass',
          filterFreq: jitter(2650 * p, 0.09),
          filterQ: 1.6,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(390 * p, 0.06),
          endFreq: 165 * p,
          duration: 0.055,
          type: 'triangle',
          volume: 0.15 * v,
          delay: d + 0.008,
          filterType: 'lowpass',
          filterFreq: 1450,
          wet: 0.06,
          pan,
        });
        break;

      case 'card_draw':
        if (
          this.playSample(g, ['card-slide-1', 'card-slide-2', 'card-slide-3'], {
            volume: 0.65 * v,
            rate: jitter(p, 0.07),
            delay: d,
            wet: 0.06,
            pan,
          })
        ) {
          break;
        }
        // Airy crisp cardstock riffle flick (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.046,
          volume: 0.14 * v,
          delay: d,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: jitter(2200 * p, 0.12),
          filterEndFreq: 3500 * p,
          filterQ: 1.5,
          wet: 0.06,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(520 * p, 0.07),
          endFreq: 360 * p,
          duration: 0.028,
          type: 'triangle',
          volume: 0.055 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        break;

      case 'card_focus':
        if (
          this.playSample(g, ['card-slide-5', 'card-slide-6'], {
            volume: 0.42 * v,
            rate: jitter(1.06 * p, 0.06),
            delay: d,
            wet: 0.03,
            pan,
          })
        ) {
          break;
        }
        // Tactile card-edge brush + subtle wood tick (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.02,
          volume: 0.11 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(3100 * p, 0.09),
          filterQ: 2.0,
          wet: 0.03,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(640 * p, 0.06),
          endFreq: 460 * p,
          duration: 0.018,
          type: 'triangle',
          volume: 0.042 * v,
          delay: d,
          wet: 0,
          pan,
        });
        break;

      case 'card_arm':
        if (
          this.playSample(g, ['chip-lay-1'], {
            volume: 0.62 * v,
            rate: jitter(1.12 * p, 0.04),
            delay: d,
            wet: 0.06,
            pan,
          })
        ) {
          break;
        }
        // Crisp brass latch detent when dragging above play threshold (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.016,
          volume: 0.13 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: 3200,
          wet: 0.04,
          pan,
        });
        this.playTone(g, {
          startFreq: 560 * p,
          endFreq: 880 * p,
          duration: 0.05,
          type: 'triangle',
          volume: 0.12 * v,
          delay: d,
          wet: 0.08,
          pan,
        });
        break;

      case 'error_buzz':
        // Firm double wood-block rejection tap
        [0, 0.068].forEach((off, i) => {
          this.playNoise(g, {
            kind: 'white',
            duration: 0.016,
            volume: 0.1 * v,
            delay: d + off,
            filterType: 'bandpass',
            filterFreq: i === 0 ? 1500 : 1250,
            filterQ: 2.2,
            wet: 0.04,
            pan,
          });
          this.playTone(g, {
            startFreq: (i === 0 ? 225 : 185) * p,
            endFreq: (i === 0 ? 168 : 138) * p,
            duration: 0.065,
            type: 'sawtooth',
            volume: 0.11 * v,
            delay: d + off,
            filterType: 'lowpass',
            filterFreq: 780,
            wet: 0.06,
            pan,
          });
        });
        break;

      case 'gavel':
        this.playGavel(g, d, v, p, pan);
        break;

      case 'jury_gain': {
        // Real chip-stack Foley layered with warm jury-nod bell chime
        const base = 523.25 * p;
        this.playSample(g, ['chips-stack-1'], {
          volume: 0.42 * v,
          rate: jitter(p, 0.05),
          delay: d,
          wet: 0.12,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.075,
          volume: 0.12 * v,
          delay: d,
          attack: 0.008,
          filterType: 'bandpass',
          filterFreq: 1600,
          filterEndFreq: 2400,
          filterQ: 1.1,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: base,
          endFreq: base,
          duration: 0.16,
          type: 'triangle',
          volume: 0.115 * v,
          delay: d,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: base * 1.25,
          endFreq: base * 1.25,
          duration: 0.2,
          type: 'triangle',
          volume: 0.105 * v,
          delay: d + 0.045,
          wet: 0.16,
          pan,
        });
        this.playTone(g, {
          startFreq: base * 2,
          endFreq: base * 2,
          duration: 0.14,
          type: 'sine',
          volume: 0.048 * v,
          delay: d + 0.045,
          wet: 0.16,
          pan,
        });
        break;
      }

      case 'poise_hit':
        // Crisp cross-examination strike: desk snap + brass edge slash + wood knock
        this.playNoise(g, {
          kind: 'white',
          duration: 0.032,
          volume: 0.22 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2800 * p, 0.08),
          filterEndFreq: 1200,
          filterQ: 1.7,
          wet: 0.12,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(540 * p, 0.05),
          endFreq: 195 * p,
          duration: 0.095,
          type: 'sawtooth',
          volume: 0.115 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1900,
          filterEndFreq: 520,
          wet: 0.12,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(310 * p, 0.05),
          endFreq: 135 * p,
          duration: 0.085,
          type: 'triangle',
          volume: 0.13 * v,
          delay: d,
          wet: 0.06,
          pan,
        });
        break;

      case 'evidence_gain':
        // Real chip clink layered with detective investigative fifth
        this.playSample(g, ['chips-collide-1'], {
          volume: 0.55 * v,
          rate: jitter(1.04 * p, 0.05),
          delay: d,
          wet: 0.1,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.018,
          volume: 0.17 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(3600 * p, 0.07),
          filterQ: 2.3,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 784 * p,
          endFreq: 784 * p,
          duration: 0.12,
          type: 'triangle',
          volume: 0.095 * v,
          delay: d + 0.01,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: 1174.66 * p,
          endFreq: 1174.66 * p,
          duration: 0.16,
          type: 'sine',
          volume: 0.085 * v,
          delay: d + 0.048,
          wet: 0.16,
          pan,
        });
        break;

      case 'block_gain':
        // Real crisp card-shove slam layered with defensive fifth
        this.playSample(g, ['card-shove-1', 'card-shove-2'], {
          volume: 0.72 * v,
          rate: jitter(p, 0.05),
          delay: d,
          wet: 0.08,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.022,
          volume: 0.18 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2100 * p, 0.07),
          filterQ: 2.0,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 260 * p,
          endFreq: 390 * p,
          duration: 0.08,
          type: 'triangle',
          volume: 0.135 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1450,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 523.25 * p,
          endFreq: 523.25 * p,
          duration: 0.13,
          type: 'triangle',
          volume: 0.085 * v,
          delay: d + 0.028,
          filterType: 'lowpass',
          filterFreq: 1800,
          wet: 0.12,
          pan,
        });
        break;

      case 'drama_up':
        // Theatrical courtroom horn slide + warm murmur swell
        this.playTone(g, {
          startFreq: 293.66 * p,
          endFreq: 440 * p,
          duration: 0.18,
          type: 'sawtooth',
          volume: 0.088 * v,
          delay: d,
          attack: 0.012,
          filterType: 'lowpass',
          filterFreq: 1750,
          filterEndFreq: 950,
          wet: 0.16,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.16,
          volume: 0.11 * v,
          delay: d,
          attack: 0.02,
          filterType: 'bandpass',
          filterFreq: 720 * p,
          filterEndFreq: 1650 * p,
          filterQ: 1.2,
          wet: 0.16,
          pan,
        });
        break;

      case 'contempt_up':
        // Stern judge scowl / low-mid warning pulse
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.05,
          volume: 0.13 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 850,
          filterQ: 1.6,
          wet: 0.1,
          pan,
        });
        [196, 207.65].forEach((f) => {
          this.playTone(g, {
            startFreq: f * p,
            endFreq: f * p * 0.96,
            duration: 0.17,
            type: 'sawtooth',
            volume: 0.078 * v,
            delay: d,
            filterType: 'lowpass',
            filterFreq: 820,
            filterQ: 2.2,
            wet: 0.12,
            pan,
          });
        });
        break;

      case 'sweat_cool':
        // Refreshing exhale + settled cool chime
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.12,
          volume: 0.1 * v,
          delay: d,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 1900,
          filterEndFreq: 820,
          filterQ: 1.3,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: 659.25 * p,
          endFreq: 783.99 * p,
          duration: 0.18,
          type: 'sine',
          volume: 0.09 * v,
          delay: d + 0.02,
          wet: 0.18,
          pan,
        });
        break;

      case 'juror_flip':
        // Brass seat-bell ding + celebratory micro-clap puff
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.13 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2100,
          filterQ: 1.3,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: 1046.5 * p,
          endFreq: 1046.5 * p,
          duration: 0.24,
          type: 'sine',
          volume: 0.11 * v,
          delay: d,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 1567.98 * p,
          endFreq: 1567.98 * p,
          duration: 0.2,
          type: 'sine',
          volume: 0.072 * v,
          delay: d + 0.03,
          wet: 0.18,
          pan,
        });
        break;

      case 'block':
        // Leather briefcase slam + crisp folder slap + resonant shield chord
        this.playTone(g, {
          startFreq: jitter(220 * p, 0.05),
          endFreq: 115 * p,
          duration: 0.09,
          type: 'triangle',
          volume: 0.17 * v,
          delay: d,
          wet: 0.06,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.036,
          volume: 0.2 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(1950 * p, 0.08),
          filterQ: 1.4,
          wet: 0.1,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(587.33 * p, 0.04),
          endFreq: 392 * p,
          duration: 0.12,
          type: 'triangle',
          volume: 0.12 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1950,
          wet: 0.1,
          pan,
        });
        break;

      case 'sweat_hit':
        // Sharp slap + tight body thump + anxious descending sting (cuts through iPhone speakers!)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.22 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2350 * p, 0.08),
          filterQ: 1.5,
          wet: 0.1,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(195 * p, 0.06),
          endFreq: 68 * p,
          duration: 0.15,
          type: 'sine',
          volume: 0.24 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.095,
          volume: 0.19 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1200 * p,
          filterEndFreq: 320,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 311.13 * p,
          endFreq: 277.18 * p,
          duration: 0.13,
          type: 'sawtooth',
          volume: 0.09 * v,
          delay: d + 0.015,
          filterType: 'lowpass',
          filterFreq: 980,
          wet: 0.12,
          pan,
        });
        break;

      case 'fine_sting':
        // Sharp paper slap + bitter short judge buzzer
        this.playNoise(g, {
          kind: 'white',
          duration: 0.026,
          volume: 0.2 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterQ: 1.8,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 220 * p,
          endFreq: 155 * p,
          duration: 0.17,
          type: 'sawtooth',
          volume: 0.11 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 860,
          wet: 0.1,
          pan,
        });
        break;

      case 'gotcha':
        // Desk slam + G2 bass punch + filtered brassy chord stab + spark shimmer
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.038,
          volume: 0.26 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1150,
          filterQ: 1.0,
          wet: 0.14,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.024,
          volume: 0.22 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2800,
          filterQ: 1.6,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: 130.8 * p,
          endFreq: 98 * p,
          duration: 0.17,
          type: 'sine',
          volume: 0.17 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        [392, 587.33].forEach((freq, idx) => {
          this.playTone(g, {
            startFreq: freq * p,
            endFreq: freq * p * 1.005,
            duration: 0.24,
            type: 'sawtooth',
            volume: 0.115 * v,
            delay: d,
            attack: 0.004,
            filterType: 'lowpass',
            filterFreq: 3100,
            filterEndFreq: 760,
            filterQ: 2.2,
            detuneCents: idx === 0 ? -5 : 5,
            wet: 0.16,
            pan,
          });
        });
        this.playTone(g, {
          startFreq: 784 * p,
          endFreq: 784 * p,
          duration: 0.24,
          type: 'triangle',
          volume: 0.095 * v,
          delay: d + 0.045,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 987.77 * p,
          endFreq: 987.77 * p,
          duration: 0.26,
          type: 'triangle',
          volume: 0.088 * v,
          delay: d + 0.06,
          wet: 0.18,
          pan,
        });
        break;

      case 'sanction':
        // Heavy rubber stamp + dissonant judge buzz + ink snap + fine slide
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.06,
          volume: 0.25 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 860,
          filterEndFreq: 200,
          wet: 0.08,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.024,
          volume: 0.19 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 3100,
          filterQ: 2,
          wet: 0.1,
          pan,
        });
        [174.6, 185.0].forEach((freq) => {
          this.playTone(g, {
            startFreq: freq,
            endFreq: freq * 0.93,
            duration: 0.25,
            type: 'sawtooth',
            volume: 0.115 * v,
            delay: d,
            filterType: 'lowpass',
            filterFreq: 920,
            filterQ: 2.6,
            wet: 0.12,
            pan,
          });
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.065,
          volume: 0.09 * v,
          delay: d + 0.09,
          filterType: 'bandpass',
          filterFreq: 1850,
          filterEndFreq: 2700,
          filterQ: 1.5,
          wet: 0.06,
          pan,
        });
        break;

      case 'deal':
        // Paper slide + sweeping pen scratches + wax seal drop + ominous A-C-E minor sag
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.13,
          volume: 0.15 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 950,
          filterEndFreq: 2500,
          filterQ: 1.8,
          wet: 0.08,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.13 * v,
          delay: d + 0.048,
          filterType: 'bandpass',
          filterFreq: 2500,
          filterEndFreq: 4200,
          filterQ: 1.8,
          wet: 0.05,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.03,
          volume: 0.13 * v,
          delay: d + 0.09,
          filterType: 'bandpass',
          filterFreq: 2700,
          filterEndFreq: 4400,
          filterQ: 1.8,
          wet: 0.05,
          pan,
        });
        this.playTone(g, {
          startFreq: 145,
          endFreq: 62,
          duration: 0.22,
          type: 'sine',
          volume: 0.21 * v,
          delay: d + 0.11,
          wet: 0.04,
          pan,
        });
        [220, 261.63, 330].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f * 0.992,
            duration: 0.36,
            type: 'triangle',
            volume: 0.095 * v,
            delay: d + 0.12,
            filterType: 'lowpass',
            filterFreq: 1250,
            wet: 0.18,
            pan,
          }),
        );
        break;

      case 'circus':
        // Brassy slide-horn bend + warm pink crowd murmur swell
        [
          { start: 293.66, end: 587.33, detune: -6 },
          { start: 415.3, end: 587.33, detune: 6 },
        ].forEach((h) => {
          this.playTone(g, {
            startFreq: h.start,
            endFreq: h.end,
            duration: 0.28,
            type: 'sawtooth',
            volume: 0.095 * v,
            delay: d,
            attack: 0.014,
            filterType: 'lowpass',
            filterFreq: 1950,
            filterEndFreq: 980,
            detuneCents: h.detune,
            wet: 0.18,
            pan,
          });
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.36,
          volume: 0.14 * v,
          delay: d,
          attack: 0.05,
          filterType: 'bandpass',
          filterFreq: 620,
          filterEndFreq: 1650,
          filterQ: 1.1,
          wet: 0.2,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.22,
          volume: 0.08 * v,
          delay: d + 0.24,
          attack: 0.02,
          filterType: 'bandpass',
          filterFreq: 1350,
          filterEndFreq: 720,
          filterQ: 1.2,
          wet: 0.18,
          pan,
        });
        break;

      case 'crack':
        // Sharp porcelain crack + panned inharmonic glass shards + poise drop thud
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.24 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: 2400,
          wet: 0.14,
          pan,
        });
        [2350, 3120, 1940, 3780].forEach((freq, i) => {
          const shardPan = (i % 2 === 0 ? -1 : 1) * 0.22 + pan;
          this.playTone(g, {
            startFreq: jitter(freq, 0.06),
            endFreq: freq * 0.88,
            duration: 0.055,
            type: 'sine',
            volume: 0.075 * v,
            delay: d + i * 0.022,
            wet: 0.14,
            pan: shardPan,
          });
          this.playTone(g, {
            startFreq: jitter(freq * 2.71, 0.06),
            endFreq: freq * 2.4,
            duration: 0.032,
            type: 'sine',
            volume: 0.032 * v,
            delay: d + i * 0.022,
            wet: 0.14,
            pan: shardPan,
          });
        });
        this.playTone(g, {
          startFreq: 310,
          endFreq: 95,
          duration: 0.15,
          type: 'triangle',
          volume: 0.19 * v,
          delay: d,
          wet: 0.08,
          pan,
        });
        break;

      case 'witness_recover':
        // Stiff breath / collar adjust
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.095,
          volume: 0.1 * v,
          delay: d,
          attack: 0.014,
          filterType: 'bandpass',
          filterFreq: 860,
          filterEndFreq: 1650,
          filterQ: 1.5,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 220,
          endFreq: 293.66,
          duration: 0.12,
          type: 'triangle',
          volume: 0.08 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 980,
          wet: 0.08,
          pan,
        });
        break;

      case 'turn_start':
        // Real crisp shuffle + desk-bell tap
        this.playSample(g, ['card-shuffle'], {
          volume: 0.42 * v,
          rate: jitter(1.18 * p, 0.04),
          delay: d,
          wet: 0.08,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.058,
          volume: 0.13 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1900,
          filterEndFreq: 3100,
          filterQ: 1.4,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 587.33 * p,
          endFreq: 587.33 * p,
          duration: 0.1,
          type: 'sine',
          volume: 0.078 * v,
          delay: d + 0.012,
          wet: 0.12,
          pan,
        });
        this.playTone(g, {
          startFreq: 392 * p,
          endFreq: 261.63 * p,
          duration: 0.045,
          type: 'triangle',
          volume: 0.07 * v,
          delay: d,
          wet: 0.06,
          pan,
        });
        break;

      case 'trial_won':
        // Double gavel + G-major brass/triad fanfare
        this.playGavel(g, d, 0.62 * v, 1.05, 0);
        this.playGavel(g, d + 0.11, 0.84 * v, 1.0, 0);
        this.playTone(g, {
          startFreq: 98,
          endFreq: 98,
          duration: 0.42,
          type: 'sine',
          volume: 0.11 * v,
          delay: d + 0.15,
          wet: 0.04,
        });
        [196.0, 246.94, 293.66, 392.0].forEach((f, i) => {
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.36,
            type: 'triangle',
            volume: 0.095 * v,
            delay: d + 0.15 + i * 0.055,
            filterType: 'lowpass',
            filterFreq: 2400,
            wet: 0.18,
          });
          this.playTone(g, {
            startFreq: f * 2,
            endFreq: f * 2,
            duration: 0.32,
            type: 'sawtooth',
            volume: 0.058 * v,
            delay: d + 0.15 + i * 0.055,
            attack: 0.01,
            filterType: 'lowpass',
            filterFreq: 2100,
            wet: 0.18,
          });
        });
        break;

      case 'trial_lost':
        this.playGavel(g, d, 0.82 * v, 0.85, 0);
        this.playTone(g, {
          startFreq: 246.94,
          endFreq: 164.81,
          duration: 0.32,
          type: 'triangle',
          volume: 0.14 * v,
          delay: d + 0.08,
          filterType: 'lowpass',
          filterFreq: 860,
          wet: 0.16,
        });
        this.playTone(g, {
          startFreq: 293.66,
          endFreq: 196.0,
          duration: 0.32,
          type: 'triangle',
          volume: 0.088 * v,
          delay: d + 0.08,
          filterType: 'lowpass',
          filterFreq: 920,
          wet: 0.16,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.14,
          volume: 0.14 * v,
          delay: d + 0.22,
          filterType: 'lowpass',
          filterFreq: 420,
          wet: 0.12,
        });
        break;

      case 'victory':
        // Double gavel + G2 anchor + G-major-9 brass fanfare + fifth sparkle
        this.playGavel(g, d, 0.66 * v, 1.04, 0);
        this.playGavel(g, d + 0.12, 0.88 * v, 1.0, 0);
        this.playTone(g, {
          startFreq: 98,
          endFreq: 98,
          duration: 0.72,
          type: 'sine',
          volume: 0.12 * v,
          delay: d + 0.16,
          wet: 0.04,
        });
        [
          [392.0, 0.16],
          [493.88, 0.24],
          [587.33, 0.32],
          [880.0, 0.4],
        ].forEach(([f, off]) => {
          this.playTone(g, {
            startFreq: f!,
            endFreq: f!,
            duration: 0.62,
            type: 'sawtooth',
            volume: 0.088 * v,
            delay: d + off!,
            attack: 0.015,
            filterType: 'lowpass',
            filterFreq: 3200,
            filterEndFreq: 1050,
            wet: 0.22,
          });
          this.playTone(g, {
            startFreq: f!,
            endFreq: f!,
            duration: 0.62,
            type: 'triangle',
            volume: 0.088 * v,
            delay: d + off!,
            attack: 0.012,
            wet: 0.22,
          });
        });
        this.playTone(g, {
          startFreq: 1568,
          endFreq: 1568,
          duration: 0.45,
          type: 'sine',
          volume: 0.06 * v,
          delay: d + 0.44,
          wet: 0.22,
        });
        this.playTone(g, {
          startFreq: 2349.3,
          endFreq: 2349.3,
          duration: 0.36,
          type: 'sine',
          volume: 0.036 * v,
          delay: d + 0.48,
          wet: 0.22,
        });
        break;

      case 'defeat':
        this.playGavel(g, d, 0.88 * v, 0.86, 0);
        [
          [220, 311.13, 0.14],
          [196, 277.18, 0.34],
        ].forEach(([f1, f2, off]) => {
          [f1!, f2!].forEach((f) =>
            this.playTone(g, {
              startFreq: f,
              endFreq: f * 0.96,
              duration: 0.42,
              type: 'sawtooth',
              volume: 0.085 * v,
              delay: d + off!,
              attack: 0.01,
              filterType: 'lowpass',
              filterFreq: 1250,
              filterEndFreq: 420,
              wet: 0.2,
            }),
          );
        });
        // Iron jail-bolt snap right before cell door slam
        this.playNoise(g, {
          kind: 'white',
          duration: 0.022,
          volume: 0.18 * v,
          delay: d + 0.47,
          filterType: 'bandpass',
          filterFreq: 2700,
          filterQ: 2.2,
          wet: 0.1,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.18,
          volume: 0.19 * v,
          delay: d + 0.49,
          filterType: 'lowpass',
          filterFreq: 520,
          wet: 0.12,
        });
        break;

      case 'tipping_point':
        // Brass desk bell with crisp striker click + harmonic shimmer
        this.playNoise(g, {
          kind: 'white',
          duration: 0.012,
          volume: 0.14 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 4200,
          filterQ: 2.0,
          wet: 0.06,
          pan,
        });
        this.playTone(g, {
          startFreq: 880,
          endFreq: 880,
          duration: 0.38,
          type: 'sine',
          volume: 0.125 * v,
          delay: d,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 2420,
          endFreq: 2420,
          duration: 0.22,
          type: 'sine',
          volume: 0.055 * v,
          delay: d,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 3960,
          endFreq: 3960,
          duration: 0.11,
          type: 'sine',
          volume: 0.028 * v,
          delay: d,
          wet: 0.16,
          pan,
        });
        this.playTone(g, {
          startFreq: 349.23,
          endFreq: 587.33,
          duration: 0.24,
          type: 'triangle',
          volume: 0.1 * v,
          delay: d + 0.06,
          wet: 0.16,
          pan,
        });
        break;

      case 'boss_twist':
        // Braam -> gavel -> saw tritone stab
        this.playTone(g, {
          startFreq: 130.8,
          endFreq: 65.4,
          duration: 0.44,
          type: 'sawtooth',
          volume: 0.14 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1050,
          filterEndFreq: 220,
          wet: 0.1,
        });
        this.playGavel(g, d + 0.09, 0.84 * v, 0.9, 0);
        [174.6, 246.9].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.36,
            type: 'sawtooth',
            volume: 0.075 * v,
            delay: d + 0.11,
            filterType: 'lowpass',
            filterFreq: 1050,
            wet: 0.18,
          }),
        );
        break;

      case 'breaking_news':
        // Camera shutter thump + climbing teletype clicks + broadcast pips
        this.playTone(g, {
          startFreq: 190,
          endFreq: 85,
          duration: 0.048,
          type: 'sine',
          volume: 0.13 * v,
          delay: d,
          wet: 0.04,
        });
        [
          { off: 0, freq: 2600 },
          { off: 0.038, freq: 3100 },
          { off: 0.076, freq: 3600 },
        ].forEach((c) =>
          this.playNoise(g, {
            kind: 'white',
            duration: 0.018,
            volume: 0.17 * v,
            delay: d + c.off,
            filterType: 'bandpass',
            filterFreq: c.freq,
            filterQ: 2.0,
            wet: 0.08,
          }),
        );
        [1046.5, 783.99, 1046.5].forEach((f, i) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.07,
            type: 'triangle',
            volume: 0.105 * v,
            delay: d + i * 0.075,
            filterType: 'lowpass',
            filterFreq: 2800,
            wet: 0.1,
          }),
        );
        break;

      case 'draft_pick':
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.19 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2700,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 392 * p,
          endFreq: 392 * p,
          duration: 0.15,
          type: 'triangle',
          volume: 0.115 * v,
          delay: d + 0.025,
          wet: 0.12,
        });
        this.playTone(g, {
          startFreq: 523.25 * p,
          endFreq: 523.25 * p,
          duration: 0.19,
          type: 'triangle',
          volume: 0.12 * v,
          delay: d + 0.065,
          wet: 0.14,
        });
        break;

      case 'notarize':
        // Embossed-seal crunch + gleaming golden foil fifth ring
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.048,
          volume: 0.22 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1350,
          filterQ: 2,
          wet: 0.1,
        });
        this.playTone(g, {
          startFreq: 160,
          endFreq: 75,
          duration: 0.095,
          type: 'sine',
          volume: 0.18 * v,
          delay: d,
          wet: 0.04,
        });
        this.playTone(g, {
          startFreq: 1175,
          endFreq: 1175,
          duration: 0.34,
          type: 'sine',
          volume: 0.105 * v,
          delay: d + 0.03,
          wet: 0.18,
        });
        this.playTone(g, {
          startFreq: 1760,
          endFreq: 1760,
          duration: 0.28,
          type: 'sine',
          volume: 0.048 * v,
          delay: d + 0.055,
          wet: 0.18,
        });
        this.playTone(g, {
          startFreq: 2350,
          endFreq: 2350,
          duration: 0.22,
          type: 'sine',
          volume: 0.05 * v,
          delay: d + 0.03,
          wet: 0.18,
        });
        break;

      case 'purge':
        // 3 staggered rapid paper-rip bursts + bin thump
        [
          { off: 0, dur: 0.068, freq: 2450 },
          { off: 0.048, dur: 0.062, freq: 3000 },
          { off: 0.095, dur: 0.075, freq: 1950 },
        ].forEach((r) => {
          this.playNoise(g, {
            kind: 'white',
            duration: r.dur,
            volume: 0.19 * v,
            delay: d + r.off,
            attack: 0.002,
            filterType: 'bandpass',
            filterFreq: jitter(r.freq, 0.08),
            filterEndFreq: 980,
            filterQ: 1.5,
            wet: 0.08,
          });
        });
        this.playTone(g, {
          startFreq: 175,
          endFreq: 68,
          duration: 0.095,
          type: 'sine',
          volume: 0.17 * v,
          delay: d + 0.175,
          wet: 0.06,
        });
        break;

      case 'relic_ping':
        // Warm shimmer for acquiring a new relic
        [
          { f: 1318.5, off: 0, vol: 0.115 },
          { f: 1975.5, off: 0.035, vol: 0.088 },
          { f: 2637.0, off: 0.07, vol: 0.06 },
        ].forEach((n) =>
          this.playTone(g, {
            startFreq: n.f,
            endFreq: n.f,
            duration: 0.24,
            type: 'sine',
            volume: n.vol * v,
            delay: d + n.off,
            wet: 0.16,
          }),
        );
        break;

      case 'relic_proc':
        // Crisp in-combat relic trigger ping
        this.playTone(g, {
          startFreq: 1318.5 * p,
          endFreq: 1318.5 * p,
          duration: 0.12,
          type: 'sine',
          volume: 0.08 * v,
          delay: d,
          wet: 0.12,
          pan,
        });
        this.playTone(g, {
          startFreq: 1975.5 * p,
          endFreq: 1975.5 * p,
          duration: 0.1,
          type: 'sine',
          volume: 0.06 * v,
          delay: d + 0.022,
          wet: 0.12,
          pan,
        });
        break;

      case 'event_good':
        [392, 493.88, 587.33].forEach((f, i) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.22,
            type: 'triangle',
            volume: 0.105 * v,
            delay: d + i * 0.045,
            wet: 0.14,
          }),
        );
        break;

      case 'event_bad':
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.055,
          volume: 0.2 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 760,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 233.08,
          endFreq: 196.0,
          duration: 0.24,
          type: 'sawtooth',
          volume: 0.095 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 900,
          wet: 0.12,
        });
        break;

      case 'node_enter':
        if (
          this.playSample(g, ['cards-pack-open-1'], {
            volume: 0.72 * v,
            rate: jitter(p, 0.05),
            delay: d,
            wet: 0.08,
          })
        ) {
          break;
        }
        // Manila dossier slap + crisp brass seal tap (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.055,
          volume: 0.16 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1650 * p,
          filterEndFreq: 2650 * p,
          filterQ: 1.4,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 310 * p,
          endFreq: 190 * p,
          duration: 0.075,
          type: 'triangle',
          volume: 0.135 * v,
          delay: d + 0.012,
          wet: 0.08,
        });
        break;

      case 'modal_open':
        if (
          this.playSample(g, ['cards-pack-take-out-1'], {
            volume: 0.62 * v,
            rate: jitter(p, 0.06),
            delay: d,
            wet: 0.06,
          })
        ) {
          break;
        }
        // Crisp folder flip (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.044,
          volume: 0.115 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2000, 0.08),
          filterEndFreq: 2800,
          filterQ: 1.5,
          wet: 0.06,
        });
        this.playTone(g, {
          startFreq: jitter(480, 0.05),
          endFreq: 620,
          duration: 0.032,
          type: 'triangle',
          volume: 0.048 * v,
          delay: d,
          wet: 0.04,
        });
        break;

      case 'page_turn':
        if (
          this.playSample(g, ['card-fan-1'], {
            volume: 0.65 * v,
            rate: jitter(p, 0.06),
            delay: d,
            wet: 0.06,
          })
        ) {
          break;
        }
        // Clear cardstock page flip (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.062,
          volume: 0.135 * v,
          delay: d,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: jitter(1850 * p, 0.09),
          filterEndFreq: 3100 * p,
          filterQ: 1.4,
          wet: 0.06,
        });
        break;

      case 'ui_click':
        if (
          this.playSample(g, ['chip-lay-3'], {
            volume: 0.56 * v,
            rate: jitter(p, 0.06),
            delay: d,
            wet: 0.04,
            pan,
          })
        ) {
          break;
        }
        // Tactile typewriter / brass desk-switch click (synth fallback)
        this.playNoise(g, {
          kind: 'white',
          duration: 0.018,
          volume: 0.14 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2950 * p, 0.08),
          filterQ: 2.2,
          wet: 0.03,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(680 * p, 0.05),
          endFreq: 380 * p,
          duration: 0.022,
          type: 'triangle',
          volume: 0.078 * v,
          delay: d,
          wet: 0,
          pan,
        });
        break;

      default:
        break;
    }
  }

  triggerHaptic(type: 'light' | 'medium' | 'heavy'): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const ms = type === 'heavy' ? 35 : type === 'medium' ? 18 : 8;
        navigator.vibrate(ms);
      }
    } catch {
      // ignore unsupported or blocked vibration calls in restricted iframes
    }
  }

  hasSeenGuide(): boolean {
    try {
      return window.localStorage.getItem(GUIDE_KEY) === '1';
    } catch {
      return false;
    }
  }

  markGuideSeen(): void {
    try {
      window.localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  hasSeenArchetypeTip(archetype: Archetype): boolean {
    try {
      return window.localStorage.getItem(`mistrial_deal_arch_tip_v1_${archetype}`) === '1';
    } catch {
      return false;
    }
  }

  markArchetypeTipSeen(archetype: Archetype): void {
    try {
      window.localStorage.setItem(`mistrial_deal_arch_tip_v1_${archetype}`, '1');
    } catch {
      // ignore storage quota errors
    }
  }

  hasAct2AccessCodeUnlock(): boolean {
    try {
      return window.localStorage.getItem(ACT2_CODE_KEY) === '1';
    } catch {
      return false;
    }
  }

  setAct2AccessCodeUnlock(unlocked: boolean): void {
    try {
      if (unlocked) {
        window.localStorage.setItem(ACT2_CODE_KEY, '1');
      } else {
        window.localStorage.removeItem(ACT2_CODE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }

  getAct2Entitlement(): Act2Entitlement {
    if (getBuildEdition() === 'full') {
      return { unlocked: true, mode: 'included' };
    }
    if (this.hasAct2AccessCodeUnlock()) {
      return { unlocked: true, mode: 'owned', canUseAccessCode: false };
    }
    return {
      unlocked: false,
      mode: 'demo_locked',
      canUseAccessCode: hasAct2AccessCodeConfigured(),
    };
  }
}
