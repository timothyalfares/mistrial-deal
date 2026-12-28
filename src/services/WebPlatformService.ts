import type { PlatformService, PlaySfxOptions, SfxId } from '../types/platform';

const STORAGE_KEY = 'mistrial_deal_run_v1';
const CAREER_KEY = 'mistrial_deal_career_v1';
const MUTE_KEY = 'mistrial_deal_muted_v1';
const GUIDE_KEY = 'mistrial_deal_guide_seen_v1';

const MASTER_GAIN_LEVEL = 0.72;
const MAX_ACTIVE_VOICES = 28;

const SFX_COOLDOWN_MS: Partial<Record<string, number>> = {
  ui_click: 28,
  card_focus: 42,
  card_arm: 60,
  relic_proc: 75,
  error_buzz: 110,
  page_turn: 65,
};

interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
  dry: GainNode;
  wet: GainNode;
  whiteNoise: AudioBuffer;
  pinkNoise: AudioBuffer;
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

function createWhiteNoiseBuffer(ctx: AudioContext, durationSec = 1.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 1.0): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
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
 * Deterministic procedural oak-courtroom impulse response (0.36s, LP ~3kHz, 8ms pre-delay).
 * Used with `convolver.normalize = false` for predictable wet level across sessions.
 */
function createRoomImpulseBuffer(ctx: AudioContext): AudioBuffer {
  const rng = makeSeededRng(0x4d495354);
  const durationSec = 0.36;
  const preDelaySamples = Math.floor(ctx.sampleRate * 0.008);
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const decay = Math.pow(1 - t, 2.8);
      const n = (rng() * 2 - 1) * decay;
      lp = lp * 0.62 + n * 0.38;
      data[i] = lp * 0.34;
    }
  }
  return buffer;
}

export class WebPlatformService implements PlatformService {
  private graph: AudioGraph | null = null;
  private muted = false;
  private unlockBound = false;
  private visibilityBound = false;
  private suspendTimer: number | null = null;
  private activeVoices = 0;
  private lastPlayedMs = new Map<string, number>();

  constructor() {
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
    this.bindFirstGestureUnlock();
    this.bindVisibilityLifecycle();
  }

  private bindVisibilityLifecycle(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      const ctx = this.graph?.ctx;
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } else if (!this.muted) {
        const state = ctx.state as string;
        if (state === 'suspended' || state === 'interrupted') {
          void ctx.resume().catch(() => {});
        }
      }
    });
  }

  private bindFirstGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const events = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      if (this.muted) return;
      const g = this.getGraph();
      if (g && g.ctx.state === 'running') {
        for (const ev of events) {
          window.removeEventListener(ev, unlock);
        }
      }
    };
    for (const ev of events) {
      window.addEventListener(ev, unlock, { passive: true });
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (next) {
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
      const g = this.getGraph();
      if (g) {
        g.master.gain.cancelScheduledValues(g.ctx.currentTime);
        g.master.gain.setTargetAtTime(MASTER_GAIN_LEVEL, g.ctx.currentTime, 0.01);
      }
    }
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

  private getGraph(): AudioGraph | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;

    if (!this.graph) {
      try {
        const ctx = new AudioCtor();

        // Glue compressor (gentle transient control) -> brickwall limiter -> master gain
        const glue = ctx.createDynamicsCompressor();
        glue.threshold.value = -16;
        glue.knee.value = 12;
        glue.ratio.value = 3.5;
        glue.attack.value = 0.006;
        glue.release.value = 0.14;

        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -2;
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

        // HPF wet send @ 240Hz so gavel/braam sub-bass never muddies the courtroom IR
        const wetHpf = ctx.createBiquadFilter();
        wetHpf.type = 'highpass';
        wetHpf.frequency.value = 240;
        wetHpf.Q.value = 0.7;

        const convolver = ctx.createConvolver();
        convolver.normalize = false;
        convolver.buffer = createRoomImpulseBuffer(ctx);

        const wetLpf = ctx.createBiquadFilter();
        wetLpf.type = 'lowpass';
        wetLpf.frequency.value = 4200;
        wetLpf.Q.value = 0.7;

        dry.connect(glue);
        wet.connect(wetHpf);
        wetHpf.connect(convolver);
        convolver.connect(wetLpf);
        wetLpf.connect(glue);
        glue.connect(limiter);
        limiter.connect(master);
        master.connect(ctx.destination);

        ctx.addEventListener('statechange', () => {
          const s = ctx.state as string;
          if (!this.muted && typeof document !== 'undefined' && !document.hidden && s === 'interrupted') {
            void ctx.resume().catch(() => {});
          }
        });

        this.graph = {
          ctx,
          master,
          dry,
          wet,
          whiteNoise: createWhiteNoiseBuffer(ctx, 1.0),
          pinkNoise: createPinkNoiseBuffer(ctx, 1.0),
        };
      } catch {
        return null;
      }
    }

    const ctxState = this.graph.ctx.state as string;
    if (ctxState === 'suspended' || ctxState === 'interrupted') {
      void this.graph.ctx.resume().catch(() => {});
    }
    return this.graph;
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
    dryGain.gain.value = Math.max(0.75, Math.cos(wetMix * Math.PI * 0.35));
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
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const { ctx } = g;
    const start = ctx.currentTime + (params.delay ?? 0);
    const attack = params.attack ?? 0.003;
    const end = start + params.duration;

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
    this.activeVoices++;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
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
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const { ctx } = g;
    const start = ctx.currentTime + (params.delay ?? 0);
    const attack = params.attack ?? 0.002;
    const end = start + params.duration;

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
    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      filter.disconnect();
      env.disconnect();
      cleanup();
    };
    src.start(start, offset, params.duration + 0.012);
    src.stop(end + 0.014);
  }

  private playGavel(g: AudioGraph, baseDelay: number, vol: number, pitchScale = 1, pan = 0): void {
    // 1. Crisp hardwood crack transient
    this.playNoise(g, {
      kind: 'white',
      duration: 0.022,
      volume: 0.22 * vol,
      delay: baseDelay,
      filterType: 'bandpass',
      filterFreq: jitter(2200 * pitchScale, 0.08),
      filterQ: 2.2,
      wet: 0.16,
      pan,
    });
    // 2. Oak sound-block knock
    this.playTone(g, {
      startFreq: jitter(390 * pitchScale, 0.05),
      endFreq: 165 * pitchScale,
      duration: 0.09,
      type: 'triangle',
      volume: 0.14 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 1300,
      wet: 0.18,
      pan,
    });
    this.playTone(g, {
      startFreq: 260 * pitchScale,
      endFreq: 130 * pitchScale,
      duration: 0.08,
      type: 'square',
      volume: 0.055 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 860,
      wet: 0.16,
      pan,
    });
    // 3. Bench sub thud (kept nearly dry for punch)
    this.playTone(g, {
      startFreq: 118 * pitchScale,
      endFreq: 44 * pitchScale,
      duration: 0.16,
      type: 'sine',
      volume: 0.21 * vol,
      delay: baseDelay,
      wet: 0.04,
      pan,
    });
  }

  playSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void {
    const cooldown = SFX_COOLDOWN_MS[sfxId];
    if (cooldown !== undefined) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const prev = this.lastPlayedMs.get(sfxId) ?? -Infinity;
      if (now - prev < cooldown) return;
      this.lastPlayedMs.set(sfxId, now);
    }

    const g = this.getGraph();
    if (!g) return;
    if ((g.ctx.state as string) !== 'running' && sfxId !== 'ui_click' && sfxId !== 'gavel') {
      // Avoid dumping a pile of delayed SFX when waking from iOS interrupted/suspended state
      return;
    }

    const d = options?.delaySec ?? 0;
    const v = options?.volumeScale ?? 1;
    const p = options?.pitchScale ?? 1;
    const pan = options?.pan ?? 0;

    switch (sfxId) {
      case 'card_play':
        // Subtle slide pre-transient + crisp cardstock snap + felt thump
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.018,
          volume: 0.07 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(1400 * p, 0.08),
          filterQ: 1.2,
          wet: 0,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.026,
          volume: 0.15 * v,
          delay: d + 0.004,
          filterType: 'bandpass',
          filterFreq: jitter(2200 * p, 0.1),
          filterQ: 1.6,
          wet: 0.05,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(215 * p, 0.06),
          endFreq: 95 * p,
          duration: 0.05,
          type: 'triangle',
          volume: 0.095 * v,
          delay: d + 0.004,
          wet: 0,
          pan,
        });
        break;

      case 'card_draw':
        // Airy crisp cardstock flick
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.042,
          volume: 0.085 * v,
          delay: d,
          attack: 0.005,
          filterType: 'bandpass',
          filterFreq: jitter(1900 * p, 0.12),
          filterEndFreq: 2900 * p,
          filterQ: 1.4,
          wet: 0.05,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(340 * p, 0.06),
          endFreq: 240 * p,
          duration: 0.028,
          type: 'triangle',
          volume: 0.025 * v,
          delay: d,
          wet: 0,
          pan,
        });
        break;

      case 'card_focus':
        this.playNoise(g, {
          kind: 'white',
          duration: 0.015,
          volume: 0.05 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2700 * p, 0.09),
          filterQ: 2.0,
          wet: 0,
          pan,
        });
        break;

      case 'card_arm':
        // Rising latch detent when dragging above play threshold
        this.playTone(g, {
          startFreq: 480 * p,
          endFreq: 740 * p,
          duration: 0.042,
          type: 'triangle',
          volume: 0.075 * v,
          delay: d,
          wet: 0.05,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.012,
          volume: 0.06 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: 3200,
          wet: 0,
          pan,
        });
        break;

      case 'error_buzz':
        // Muted double wood tap for unaffordable / blocked actions
        [0, 0.055].forEach((off, i) => {
          this.playTone(g, {
            startFreq: (i === 0 ? 148 : 126) * p,
            endFreq: (i === 0 ? 120 : 102) * p,
            duration: 0.048,
            type: 'triangle',
            volume: 0.11 * v,
            delay: d + off,
            filterType: 'lowpass',
            filterFreq: 520,
            wet: 0.04,
            pan,
          });
        });
        break;

      case 'gavel':
        this.playGavel(g, d, v, p, pan);
        break;

      case 'block':
        // Leather briefcase thump + crisp folder slap + subtle guard tone
        this.playTone(g, {
          startFreq: jitter(155 * p, 0.05),
          endFreq: 85 * p,
          duration: 0.075,
          type: 'sine',
          volume: 0.12 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.032,
          volume: 0.13 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: jitter(1450 * p, 0.08),
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(520 * p, 0.05),
          endFreq: 340 * p,
          duration: 0.085,
          type: 'triangle',
          volume: 0.105 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1650,
          wet: 0.08,
          pan,
        });
        break;

      case 'sweat_hit':
        // Tight body impact + nervous damp hiss + descending half-step sting
        this.playTone(g, {
          startFreq: jitter(152 * p, 0.06),
          endFreq: 56 * p,
          duration: 0.14,
          type: 'sine',
          volume: 0.22 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.085,
          volume: 0.17 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 980 * p,
          filterEndFreq: 280,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 247 * p,
          endFreq: 233 * p,
          duration: 0.11,
          type: 'sawtooth',
          volume: 0.06 * v,
          delay: d + 0.015,
          filterType: 'lowpass',
          filterFreq: 680,
          wet: 0.1,
          pan,
        });
        break;

      case 'fine_sting':
        // Sharp paper slap + bitter short judge buzzer
        this.playNoise(g, {
          kind: 'white',
          duration: 0.022,
          volume: 0.15 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2400,
          filterQ: 1.8,
          wet: 0.08,
          pan,
        });
        this.playTone(g, {
          startFreq: 170 * p,
          endFreq: 128 * p,
          duration: 0.16,
          type: 'sawtooth',
          volume: 0.085 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 640,
          wet: 0.1,
          pan,
        });
        break;

      case 'gotcha':
        // Desk slam + G2 bass punch + filtered brassy chord stab + spark shimmer
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.034,
          volume: 0.21 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 920,
          filterQ: 1.0,
          wet: 0.14,
          pan,
        });
        this.playTone(g, {
          startFreq: 98 * p,
          endFreq: 98 * p,
          duration: 0.16,
          type: 'sine',
          volume: 0.14 * v,
          delay: d,
          wet: 0.04,
          pan,
        });
        [392, 587.33].forEach((freq, idx) => {
          this.playTone(g, {
            startFreq: freq * p,
            endFreq: freq * p * 1.005,
            duration: 0.22,
            type: 'sawtooth',
            volume: 0.095 * v,
            delay: d,
            attack: 0.004,
            filterType: 'lowpass',
            filterFreq: 2800,
            filterEndFreq: 680,
            filterQ: 2.4,
            detuneCents: idx === 0 ? -5 : 5,
            wet: 0.16,
            pan,
          });
        });
        this.playTone(g, {
          startFreq: 784 * p,
          endFreq: 784 * p,
          duration: 0.22,
          type: 'triangle',
          volume: 0.075 * v,
          delay: d + 0.045,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 987.77 * p,
          endFreq: 987.77 * p,
          duration: 0.24,
          type: 'triangle',
          volume: 0.068 * v,
          delay: d + 0.06,
          wet: 0.18,
          pan,
        });
        break;

      case 'sanction':
        // Heavy rubber stamp + dissonant judge buzz + ink snap + fine slide
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.055,
          volume: 0.21 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 680,
          filterEndFreq: 180,
          wet: 0.06,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.02,
          volume: 0.14 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 3100,
          filterQ: 2,
          wet: 0.1,
          pan,
        });
        [138.6, 146.8].forEach((freq) => {
          this.playTone(g, {
            startFreq: freq,
            endFreq: freq * 0.94,
            duration: 0.24,
            type: 'sawtooth',
            volume: 0.095 * v,
            delay: d,
            filterType: 'lowpass',
            filterFreq: 760,
            filterQ: 2.8,
            wet: 0.12,
            pan,
          });
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.065,
          volume: 0.06 * v,
          delay: d + 0.09,
          filterType: 'bandpass',
          filterFreq: 1800,
          filterEndFreq: 2600,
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
          volume: 0.11 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 900,
          filterEndFreq: 2400,
          filterQ: 1.8,
          wet: 0.08,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.026,
          volume: 0.09 * v,
          delay: d + 0.048,
          filterType: 'bandpass',
          filterFreq: 2400,
          filterEndFreq: 4200,
          filterQ: 1.8,
          wet: 0.05,
          pan,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.09 * v,
          delay: d + 0.09,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterEndFreq: 4400,
          filterQ: 1.8,
          wet: 0.05,
          pan,
        });
        this.playTone(g, {
          startFreq: 132,
          endFreq: 56,
          duration: 0.22,
          type: 'sine',
          volume: 0.19 * v,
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
            volume: 0.075 * v,
            delay: d + 0.12,
            filterType: 'lowpass',
            filterFreq: 1050,
            wet: 0.18,
            pan,
          }),
        );
        break;

      case 'circus':
        // Brassy slide-horn bend + warm pink crowd murmur swell (no chiptune squares!)
        [
          { start: 293.66, end: 587.33, detune: -6 },
          { start: 415.3, end: 587.33, detune: 6 },
        ].forEach((h) => {
          this.playTone(g, {
            startFreq: h.start,
            endFreq: h.end,
            duration: 0.28,
            type: 'sawtooth',
            volume: 0.075 * v,
            delay: d,
            attack: 0.014,
            filterType: 'lowpass',
            filterFreq: 1650,
            filterEndFreq: 920,
            detuneCents: h.detune,
            wet: 0.18,
            pan,
          });
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.36,
          volume: 0.11 * v,
          delay: d,
          attack: 0.06,
          filterType: 'bandpass',
          filterFreq: 550,
          filterEndFreq: 1450,
          filterQ: 1.1,
          wet: 0.2,
          pan,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.22,
          volume: 0.06 * v,
          delay: d + 0.24,
          attack: 0.02,
          filterType: 'bandpass',
          filterFreq: 1300,
          filterEndFreq: 680,
          filterQ: 1.2,
          wet: 0.18,
          pan,
        });
        break;

      case 'crack':
        // Sharp porcelain crack + panned inharmonic glass shards + poise drop thud
        this.playNoise(g, {
          kind: 'white',
          duration: 0.024,
          volume: 0.18 * v,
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
            duration: 0.048,
            type: 'sine',
            volume: 0.055 * v,
            delay: d + i * 0.022,
            wet: 0.14,
            pan: shardPan,
          });
          this.playTone(g, {
            startFreq: jitter(freq * 2.71, 0.06),
            endFreq: freq * 2.4,
            duration: 0.028,
            type: 'sine',
            volume: 0.022 * v,
            delay: d + i * 0.022,
            wet: 0.14,
            pan: shardPan,
          });
        });
        this.playTone(g, {
          startFreq: 260,
          endFreq: 82,
          duration: 0.15,
          type: 'triangle',
          volume: 0.16 * v,
          delay: d,
          wet: 0.08,
          pan,
        });
        break;

      case 'witness_recover':
        // Subtle stiff breath / collar adjust
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.09,
          volume: 0.065 * v,
          delay: d,
          attack: 0.015,
          filterType: 'bandpass',
          filterFreq: 720,
          filterEndFreq: 1480,
          filterQ: 1.6,
          wet: 0.06,
          pan,
        });
        this.playTone(g, {
          startFreq: 196,
          endFreq: 261.63,
          duration: 0.12,
          type: 'triangle',
          volume: 0.05 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 820,
          wet: 0.06,
          pan,
        });
        break;

      case 'turn_start':
        // Crisp desk knock + light page flip
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.055,
          volume: 0.07 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1600,
          filterEndFreq: 2600,
          filterQ: 1.3,
          wet: 0.05,
          pan,
        });
        this.playTone(g, {
          startFreq: 310 * p,
          endFreq: 220 * p,
          duration: 0.045,
          type: 'triangle',
          volume: 0.05 * v,
          delay: d,
          wet: 0.05,
          pan,
        });
        break;

      case 'trial_won':
        // Double gavel + G-major brass/triad fanfare (harmonized with victory!)
        this.playGavel(g, d, 0.56 * v, 1.05, 0);
        this.playGavel(g, d + 0.11, 0.78 * v, 1.0, 0);
        this.playTone(g, {
          startFreq: 98,
          endFreq: 98,
          duration: 0.42,
          type: 'sine',
          volume: 0.1 * v,
          delay: d + 0.15,
          wet: 0.04,
        });
        [196.0, 246.94, 293.66, 392.0].forEach((f, i) => {
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.36,
            type: 'triangle',
            volume: 0.08 * v,
            delay: d + 0.15 + i * 0.055,
            filterType: 'lowpass',
            filterFreq: 2200,
            wet: 0.18,
          });
          this.playTone(g, {
            startFreq: f * 2,
            endFreq: f * 2,
            duration: 0.32,
            type: 'sawtooth',
            volume: 0.045 * v,
            delay: d + 0.15 + i * 0.055,
            attack: 0.01,
            filterType: 'lowpass',
            filterFreq: 1850,
            wet: 0.18,
          });
        });
        break;

      case 'trial_lost':
        this.playGavel(g, d, 0.78 * v, 0.85, 0);
        this.playTone(g, {
          startFreq: 220,
          endFreq: 147,
          duration: 0.32,
          type: 'triangle',
          volume: 0.12 * v,
          delay: d + 0.08,
          filterType: 'lowpass',
          filterFreq: 640,
          wet: 0.16,
        });
        this.playTone(g, {
          startFreq: 261.63,
          endFreq: 174.61,
          duration: 0.32,
          type: 'triangle',
          volume: 0.068 * v,
          delay: d + 0.08,
          filterType: 'lowpass',
          filterFreq: 720,
          wet: 0.16,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.14,
          volume: 0.12 * v,
          delay: d + 0.22,
          filterType: 'lowpass',
          filterFreq: 320,
          wet: 0.12,
        });
        break;

      case 'victory':
        // Double gavel + G2 anchor + G-major-9 brass fanfare + fifth sparkle
        this.playGavel(g, d, 0.6 * v, 1.04, 0);
        this.playGavel(g, d + 0.12, 0.82 * v, 1.0, 0);
        this.playTone(g, {
          startFreq: 98,
          endFreq: 98,
          duration: 0.72,
          type: 'sine',
          volume: 0.11 * v,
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
            volume: 0.072 * v,
            delay: d + off!,
            attack: 0.015,
            filterType: 'lowpass',
            filterFreq: 3100,
            filterEndFreq: 950,
            wet: 0.22,
          });
          this.playTone(g, {
            startFreq: f!,
            endFreq: f!,
            duration: 0.62,
            type: 'triangle',
            volume: 0.072 * v,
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
          volume: 0.046 * v,
          delay: d + 0.44,
          wet: 0.22,
        });
        this.playTone(g, {
          startFreq: 2349.3,
          endFreq: 2349.3,
          duration: 0.36,
          type: 'sine',
          volume: 0.028 * v,
          delay: d + 0.48,
          wet: 0.22,
        });
        break;

      case 'defeat':
        this.playGavel(g, d, 0.85 * v, 0.86, 0);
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
              volume: 0.065 * v,
              delay: d + off!,
              attack: 0.01,
              filterType: 'lowpass',
              filterFreq: 1100,
              filterEndFreq: 380,
              wet: 0.2,
            }),
          );
        });
        // Iron jail-bolt snap right before cell door slam
        this.playNoise(g, {
          kind: 'white',
          duration: 0.018,
          volume: 0.13 * v,
          delay: d + 0.47,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterQ: 2.2,
          wet: 0.1,
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.18,
          volume: 0.15 * v,
          delay: d + 0.49,
          filterType: 'lowpass',
          filterFreq: 450,
          wet: 0.12,
        });
        break;

      case 'tipping_point':
        // Brass desk bell with crisp striker click + 3rd partial
        this.playNoise(g, {
          kind: 'white',
          duration: 0.008,
          volume: 0.1 * v,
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
          volume: 0.105 * v,
          delay: d,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 2420,
          endFreq: 2420,
          duration: 0.22,
          type: 'sine',
          volume: 0.04 * v,
          delay: d,
          wet: 0.18,
          pan,
        });
        this.playTone(g, {
          startFreq: 3960,
          endFreq: 3960,
          duration: 0.11,
          type: 'sine',
          volume: 0.02 * v,
          delay: d,
          wet: 0.16,
          pan,
        });
        this.playTone(g, {
          startFreq: 349.23,
          endFreq: 587.33,
          duration: 0.24,
          type: 'triangle',
          volume: 0.085 * v,
          delay: d + 0.06,
          wet: 0.16,
          pan,
        });
        break;

      case 'boss_twist':
        // Staged to prevent transient pileup: braam -> gavel -> saw tritone stab
        this.playTone(g, {
          startFreq: 98,
          endFreq: 52,
          duration: 0.44,
          type: 'sawtooth',
          volume: 0.12 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 900,
          filterEndFreq: 180,
          wet: 0.08,
        });
        this.playGavel(g, d + 0.09, 0.78 * v, 0.9, 0);
        [174.6, 246.9].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.36,
            type: 'sawtooth',
            volume: 0.055 * v,
            delay: d + 0.11,
            filterType: 'lowpass',
            filterFreq: 880,
            wet: 0.18,
          }),
        );
        break;

      case 'breaking_news':
        // Camera shutter thump + climbing teletype clicks + broadcast pips
        this.playTone(g, {
          startFreq: 150,
          endFreq: 70,
          duration: 0.045,
          type: 'sine',
          volume: 0.1 * v,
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
            duration: 0.015,
            volume: 0.14 * v,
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
            duration: 0.065,
            type: 'triangle',
            volume: 0.085 * v,
            delay: d + i * 0.075,
            filterType: 'lowpass',
            filterFreq: 2600,
            wet: 0.1,
          }),
        );
        break;

      case 'draft_pick':
        this.playNoise(g, {
          kind: 'white',
          duration: 0.024,
          volume: 0.13 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2500,
          wet: 0.06,
        });
        this.playTone(g, {
          startFreq: 392 * p,
          endFreq: 392 * p,
          duration: 0.14,
          type: 'triangle',
          volume: 0.085 * v,
          delay: d + 0.025,
          wet: 0.1,
        });
        this.playTone(g, {
          startFreq: 523.25 * p,
          endFreq: 523.25 * p,
          duration: 0.18,
          type: 'triangle',
          volume: 0.09 * v,
          delay: d + 0.065,
          wet: 0.12,
        });
        break;

      case 'notarize':
        // Embossed-seal crunch + gleaming golden foil fifth ring
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.045,
          volume: 0.18 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1200,
          filterQ: 2,
          wet: 0.1,
        });
        this.playTone(g, {
          startFreq: 120,
          endFreq: 60,
          duration: 0.09,
          type: 'sine',
          volume: 0.15 * v,
          delay: d,
          wet: 0.04,
        });
        this.playTone(g, {
          startFreq: 1175,
          endFreq: 1175,
          duration: 0.34,
          type: 'sine',
          volume: 0.088 * v,
          delay: d + 0.03,
          wet: 0.18,
        });
        this.playTone(g, {
          startFreq: 1760,
          endFreq: 1760,
          duration: 0.28,
          type: 'sine',
          volume: 0.034 * v,
          delay: d + 0.055,
          wet: 0.18,
        });
        this.playTone(g, {
          startFreq: 2350,
          endFreq: 2350,
          duration: 0.22,
          type: 'sine',
          volume: 0.04 * v,
          delay: d + 0.03,
          wet: 0.18,
        });
        break;

      case 'purge':
        // 3 staggered rapid paper-rip bursts + bin thump
        [
          { off: 0, dur: 0.065, freq: 2400 },
          { off: 0.048, dur: 0.06, freq: 2950 },
          { off: 0.095, dur: 0.072, freq: 1900 },
        ].forEach((r) => {
          this.playNoise(g, {
            kind: 'white',
            duration: r.dur,
            volume: 0.14 * v,
            delay: d + r.off,
            attack: 0.002,
            filterType: 'bandpass',
            filterFreq: jitter(r.freq, 0.08),
            filterEndFreq: 950,
            filterQ: 1.5,
            wet: 0.08,
          });
        });
        this.playTone(g, {
          startFreq: 140,
          endFreq: 52,
          duration: 0.09,
          type: 'sine',
          volume: 0.14 * v,
          delay: d + 0.175,
          wet: 0.05,
        });
        break;

      case 'relic_ping':
        // Warm boosted shimmer for acquiring a new relic
        [
          { f: 1318.5, off: 0, vol: 0.095 },
          { f: 1975.5, off: 0.035, vol: 0.072 },
          { f: 2637.0, off: 0.07, vol: 0.048 },
        ].forEach((n) =>
          this.playTone(g, {
            startFreq: n.f,
            endFreq: n.f,
            duration: 0.22,
            type: 'sine',
            volume: n.vol * v,
            delay: d + n.off,
            wet: 0.16,
          }),
        );
        break;

      case 'relic_proc':
        // Subtle in-combat relic trigger ping
        this.playTone(g, {
          startFreq: 1318.5 * p,
          endFreq: 1318.5 * p,
          duration: 0.12,
          type: 'sine',
          volume: 0.055 * v,
          delay: d,
          wet: 0.12,
          pan,
        });
        this.playTone(g, {
          startFreq: 1975.5 * p,
          endFreq: 1975.5 * p,
          duration: 0.1,
          type: 'sine',
          volume: 0.04 * v,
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
            duration: 0.2,
            type: 'triangle',
            volume: 0.085 * v,
            delay: d + i * 0.045,
            wet: 0.14,
          }),
        );
        break;

      case 'event_bad':
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.05,
          volume: 0.16 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 600,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 207.65,
          endFreq: 185,
          duration: 0.24,
          type: 'sawtooth',
          volume: 0.075 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 720,
          wet: 0.12,
        });
        break;

      case 'node_enter':
        // Folder open / desk tap
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.065,
          volume: 0.1 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1300,
          filterEndFreq: 2100,
          filterQ: 1.4,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 175 * p,
          endFreq: 120 * p,
          duration: 0.07,
          type: 'triangle',
          volume: 0.09 * v,
          delay: d + 0.015,
          wet: 0.06,
        });
        break;

      case 'modal_open':
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.04,
          volume: 0.06 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(1750, 0.08),
          filterQ: 1.5,
          wet: 0.04,
        });
        break;

      case 'page_turn':
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.06,
          volume: 0.075 * v,
          delay: d,
          attack: 0.006,
          filterType: 'bandpass',
          filterFreq: jitter(1650 * p, 0.09),
          filterEndFreq: 2700 * p,
          filterQ: 1.3,
          wet: 0.04,
        });
        break;

      case 'ui_click':
        this.playNoise(g, {
          kind: 'white',
          duration: 0.014,
          volume: 0.075 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2800 * p, 0.08),
          filterQ: 2.5,
          wet: 0,
          pan,
        });
        this.playTone(g, {
          startFreq: jitter(420 * p, 0.05),
          endFreq: 280 * p,
          duration: 0.012,
          type: 'triangle',
          volume: 0.025 * v,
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
}
