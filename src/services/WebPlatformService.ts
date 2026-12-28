import type { PlatformService, PlaySfxOptions, SfxId } from '../types/platform';

const STORAGE_KEY = 'mistrial_deal_run_v1';
const CAREER_KEY = 'mistrial_deal_career_v1';
const MUTE_KEY = 'mistrial_deal_muted_v1';
const GUIDE_KEY = 'mistrial_deal_guide_seen_v1';

interface AudioGraph {
  ctx: AudioContext;
  dry: GainNode;
  wet: GainNode;
  whiteNoise: AudioBuffer;
  pinkNoise: AudioBuffer;
}

function jitter(value: number, pct = 0.05): number {
  return value * (1 + (Math.random() * 2 - 1) * pct);
}

function createWhiteNoiseBuffer(ctx: AudioContext, durationSec = 0.5): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 0.5): AudioBuffer {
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
 * Generates a short procedural oak-courtroom impulse response (0.36s, LP ~3kHz, 8ms pre-delay).
 */
function createRoomImpulseBuffer(ctx: AudioContext): AudioBuffer {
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
      const n = (Math.random() * 2 - 1) * decay;
      lp = lp * 0.62 + n * 0.38;
      data[i] = lp * 0.85;
    }
  }
  return buffer;
}

export class WebPlatformService implements PlatformService {
  private graph: AudioGraph | null = null;
  private muted = false;
  private unlockBound = false;
  private visibilityBound = false;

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
    const unlock = () => {
      if (this.muted) return;
      this.getGraph();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (!next) {
      this.getGraph();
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
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.12;

        const master = ctx.createGain();
        master.gain.value = 0.85;

        const dry = ctx.createGain();
        dry.gain.value = 1;

        const wet = ctx.createGain();
        wet.gain.value = 1;

        const convolver = ctx.createConvolver();
        convolver.buffer = createRoomImpulseBuffer(ctx);

        dry.connect(comp);
        wet.connect(convolver);
        convolver.connect(comp);
        comp.connect(master);
        master.connect(ctx.destination);

        this.graph = {
          ctx,
          dry,
          wet,
          whiteNoise: createWhiteNoiseBuffer(ctx, 0.5),
          pinkNoise: createPinkNoiseBuffer(ctx, 0.5),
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
  ): { dryGain: GainNode | null; wetGain: GainNode | null } {
    if (wetMix <= 0) {
      node.connect(g.dry);
      return { dryGain: null, wetGain: null };
    }

    const dryGain = g.ctx.createGain();
    dryGain.gain.value = 1 - wetMix * 0.4;
    node.connect(dryGain);
    dryGain.connect(g.dry);

    const wetGain = g.ctx.createGain();
    wetGain.gain.value = wetMix;
    node.connect(wetGain);
    wetGain.connect(g.wet);
    return { dryGain, wetGain };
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
    },
  ): void {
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

    const { dryGain, wetGain } = this.route(g, env, params.wet ?? 0.1);
    osc.onended = () => {
      osc.disconnect();
      filter?.disconnect();
      env.disconnect();
      dryGain?.disconnect();
      wetGain?.disconnect();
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
    },
  ): void {
    const { ctx } = g;
    const start = ctx.currentTime + (params.delay ?? 0);
    const attack = params.attack ?? 0.002;
    const end = start + params.duration;

    const src = ctx.createBufferSource();
    src.buffer = params.kind === 'pink' ? g.pinkNoise : g.whiteNoise;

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
    const { dryGain, wetGain } = this.route(g, env, params.wet ?? 0.06);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      env.disconnect();
      dryGain?.disconnect();
      wetGain?.disconnect();
    };
    src.start(start);
    src.stop(end + 0.01);
  }

  private playGavel(g: AudioGraph, baseDelay: number, vol: number, pitchScale = 1): void {
    // 1. Crisp hardwood crack transient
    this.playNoise(g, {
      kind: 'white',
      duration: 0.022,
      volume: 0.28 * vol,
      delay: baseDelay,
      filterType: 'bandpass',
      filterFreq: jitter(2200 * pitchScale, 0.08),
      filterQ: 2.2,
      wet: 0.16,
    });
    // 2. Oak sound-block knock
    this.playTone(g, {
      startFreq: jitter(390 * pitchScale, 0.05),
      endFreq: 165 * pitchScale,
      duration: 0.09,
      type: 'triangle',
      volume: 0.17 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 1300,
      wet: 0.18,
    });
    this.playTone(g, {
      startFreq: 260 * pitchScale,
      endFreq: 130 * pitchScale,
      duration: 0.08,
      type: 'square',
      volume: 0.07 * vol,
      delay: baseDelay,
      filterType: 'lowpass',
      filterFreq: 860,
      wet: 0.18,
    });
    // 3. Bench sub thud
    this.playTone(g, {
      startFreq: 118 * pitchScale,
      endFreq: 44 * pitchScale,
      duration: 0.16,
      type: 'sine',
      volume: 0.26 * vol,
      delay: baseDelay,
      wet: 0.18,
    });
  }

  playSfx(sfxId: SfxId | string, options?: PlaySfxOptions): void {
    const g = this.getGraph();
    if (!g) return;
    const d = options?.delaySec ?? 0;
    const v = options?.volumeScale ?? 1;

    switch (sfxId) {
      case 'card_play':
        // Crisp cardstock snap + felt thump
        this.playNoise(g, {
          kind: 'white',
          duration: 0.028,
          volume: 0.16 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2200, 0.1),
          filterQ: 1.6,
          wet: 0.04,
        });
        this.playTone(g, {
          startFreq: jitter(215, 0.06),
          endFreq: 95,
          duration: 0.052,
          type: 'triangle',
          volume: 0.1 * v,
          delay: d,
          wet: 0.04,
        });
        break;

      case 'gavel':
        this.playGavel(g, d, v, 1);
        break;

      case 'block':
        // Clean folder slap + hollow guard tone
        this.playNoise(g, {
          kind: 'white',
          duration: 0.032,
          volume: 0.14 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: jitter(1450, 0.08),
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: jitter(520, 0.05),
          endFreq: 340,
          duration: 0.08,
          type: 'triangle',
          volume: 0.12 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 1600,
          wet: 0.08,
        });
        break;

      case 'gotcha':
        // Desk slam + filtered brassy chord stab + spark shimmer
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.034,
          volume: 0.24 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 920,
          filterQ: 1.0,
          wet: 0.14,
        });
        [392, 587.33].forEach((freq, idx) => {
          this.playTone(g, {
            startFreq: freq,
            endFreq: freq * 1.005,
            duration: 0.22,
            type: 'sawtooth',
            volume: 0.11 * v,
            delay: d,
            attack: 0.004,
            filterType: 'lowpass',
            filterFreq: 2800,
            filterEndFreq: 680,
            filterQ: 2.4,
            detuneCents: idx === 0 ? -5 : 5,
            wet: 0.16,
          });
        });
        this.playTone(g, {
          startFreq: 784,
          endFreq: 784,
          duration: 0.22,
          type: 'triangle',
          volume: 0.08 * v,
          delay: d + 0.045,
          wet: 0.2,
        });
        this.playTone(g, {
          startFreq: 987.77,
          endFreq: 987.77,
          duration: 0.24,
          type: 'triangle',
          volume: 0.07 * v,
          delay: d + 0.06,
          wet: 0.2,
        });
        break;

      case 'sanction':
        // Heavy rubber stamp + dissonant judge buzz + ink snap
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.055,
          volume: 0.3 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 680,
          filterEndFreq: 180,
          wet: 0.16,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.02,
          volume: 0.16 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 3100,
          filterQ: 2,
          wet: 0.1,
        });
        [138.6, 146.8].forEach((freq) => {
          this.playTone(g, {
            startFreq: freq,
            endFreq: freq * 0.94,
            duration: 0.25,
            type: 'sawtooth',
            volume: 0.11 * v,
            delay: d,
            filterType: 'lowpass',
            filterFreq: 760,
            filterQ: 2.8,
            wet: 0.15,
          });
        });
        break;

      case 'deal':
        // Paper slide + pen scratch + wax seal drop + resolved 5th
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.13,
          volume: 0.12 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 900,
          filterEndFreq: 2400,
          filterQ: 1.8,
          wet: 0.08,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.022,
          volume: 0.1 * v,
          delay: d + 0.05,
          filterType: 'highpass',
          filterFreq: 3200,
          wet: 0.05,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.022,
          volume: 0.1 * v,
          delay: d + 0.09,
          filterType: 'highpass',
          filterFreq: 3200,
          wet: 0.05,
        });
        this.playTone(g, {
          startFreq: 132,
          endFreq: 56,
          duration: 0.22,
          type: 'sine',
          volume: 0.2 * v,
          delay: d + 0.11,
          wet: 0.18,
        });
        [220, 330].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.34,
            type: 'triangle',
            volume: 0.09 * v,
            delay: d + 0.12,
            filterType: 'lowpass',
            filterFreq: 1100,
            wet: 0.2,
          }),
        );
        break;

      case 'circus':
        // Rising brassy horn bend + crowd/cymbal wash + rapid blips
        this.playTone(g, {
          startFreq: 310,
          endFreq: 720,
          duration: 0.24,
          type: 'sawtooth',
          volume: 0.09 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 1150,
          filterQ: 2.0,
          wet: 0.18,
        });
        this.playNoise(g, {
          kind: 'white',
          duration: 0.32,
          volume: 0.09 * v,
          delay: d,
          attack: 0.04,
          filterType: 'bandpass',
          filterFreq: 820,
          filterEndFreq: 3400,
          filterQ: 1.2,
          wet: 0.2,
        });
        [660, 880, 740].forEach((freq, i) =>
          this.playTone(g, {
            startFreq: freq,
            endFreq: freq,
            duration: 0.04,
            type: 'square',
            volume: 0.055 * v,
            delay: d + i * 0.07,
            filterType: 'lowpass',
            filterFreq: 2100,
            wet: 0.12,
          }),
        );
        break;

      case 'crack':
        // Sharp porcelain crack + cascading shards + poise drop thud
        this.playNoise(g, {
          kind: 'white',
          duration: 0.026,
          volume: 0.24 * v,
          delay: d,
          filterType: 'highpass',
          filterFreq: 3600,
          wet: 0.14,
        });
        [2400, 3150, 1980, 3920].forEach((freq, i) =>
          this.playTone(g, {
            startFreq: jitter(freq, 0.06),
            endFreq: freq * 0.85,
            duration: 0.04,
            type: 'triangle',
            volume: 0.065 * v,
            delay: d + i * 0.024,
            wet: 0.14,
          }),
        );
        this.playTone(g, {
          startFreq: 260,
          endFreq: 82,
          duration: 0.15,
          type: 'triangle',
          volume: 0.18 * v,
          delay: d,
          wet: 0.12,
        });
        break;

      case 'trial_won':
        // Crisp double gavel + warm rising triad
        this.playGavel(g, d, 0.65 * v, 1.05);
        this.playGavel(g, d + 0.11, 0.9 * v, 1.0);
        [261.63, 329.63, 392.0, 523.25].forEach((f, i) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.34,
            type: 'triangle',
            volume: 0.11 * v,
            delay: d + 0.15 + i * 0.06,
            filterType: 'lowpass',
            filterFreq: 2200,
            wet: 0.2,
          }),
        );
        break;

      case 'trial_lost':
        this.playGavel(g, d, 0.85 * v, 0.85);
        this.playTone(g, {
          startFreq: 220,
          endFreq: 147,
          duration: 0.32,
          type: 'triangle',
          volume: 0.14 * v,
          delay: d + 0.08,
          filterType: 'lowpass',
          filterFreq: 640,
          wet: 0.18,
        });
        break;

      case 'victory':
        // Authoritative double gavel + warm brassy major-9 fanfare + sparkle
        this.playGavel(g, d, 0.7 * v, 1.04);
        this.playGavel(g, d + 0.12, 1.0 * v, 1.0);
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
            volume: 0.08 * v,
            delay: d + off!,
            attack: 0.015,
            filterType: 'lowpass',
            filterFreq: 3100,
            filterEndFreq: 950,
            wet: 0.24,
          });
          this.playTone(g, {
            startFreq: f!,
            endFreq: f!,
            duration: 0.62,
            type: 'triangle',
            volume: 0.08 * v,
            delay: d + off!,
            attack: 0.012,
            wet: 0.24,
          });
        });
        this.playTone(g, {
          startFreq: 1568,
          endFreq: 1568,
          duration: 0.45,
          type: 'sine',
          volume: 0.05 * v,
          delay: d + 0.44,
          wet: 0.24,
        });
        break;

      case 'defeat':
        this.playGavel(g, d, 1.0 * v, 0.86);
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
              volume: 0.07 * v,
              delay: d + off!,
              attack: 0.01,
              filterType: 'lowpass',
              filterFreq: 1100,
              filterEndFreq: 380,
              wet: 0.22,
            }),
          );
        });
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.18,
          volume: 0.16 * v,
          delay: d + 0.48,
          filterType: 'lowpass',
          filterFreq: 450,
          wet: 0.18,
        });
        break;

      case 'tipping_point':
        // Brass desk bell + warm rising 6th
        this.playTone(g, {
          startFreq: 880,
          endFreq: 880,
          duration: 0.38,
          type: 'sine',
          volume: 0.11 * v,
          delay: d,
          wet: 0.2,
        });
        this.playTone(g, {
          startFreq: 2420,
          endFreq: 2420,
          duration: 0.22,
          type: 'sine',
          volume: 0.04 * v,
          delay: d,
          wet: 0.2,
        });
        this.playTone(g, {
          startFreq: 349.23,
          endFreq: 587.33,
          duration: 0.24,
          type: 'triangle',
          volume: 0.09 * v,
          delay: d + 0.06,
          wet: 0.18,
        });
        break;

      case 'boss_twist':
        // Sub braam drop + warning gavel + dissonant brass stab
        this.playTone(g, {
          startFreq: 98,
          endFreq: 52,
          duration: 0.44,
          type: 'sawtooth',
          volume: 0.16 * v,
          delay: d,
          filterType: 'lowpass',
          filterFreq: 900,
          filterEndFreq: 180,
          wet: 0.24,
        });
        this.playGavel(g, d + 0.03, 0.85 * v, 0.9);
        [174.6, 246.9].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.36,
            type: 'square',
            volume: 0.065 * v,
            delay: d + 0.06,
            filterType: 'lowpass',
            filterFreq: 720,
            wet: 0.22,
          }),
        );
        break;

      case 'breaking_news':
        // Paparazzi flash/teletype clicks + broadcast pips
        [0, 0.038, 0.076].forEach((off) =>
          this.playNoise(g, {
            kind: 'white',
            duration: 0.015,
            volume: 0.16 * v,
            delay: d + off,
            filterType: 'highpass',
            filterFreq: 2800,
            wet: 0.08,
          }),
        );
        [1046.5, 783.99, 1046.5].forEach((f, i) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.065,
            type: 'triangle',
            volume: 0.09 * v,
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
          volume: 0.14 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: 2500,
          wet: 0.06,
        });
        [392, 523.25].forEach((f) =>
          this.playTone(g, {
            startFreq: f,
            endFreq: f,
            duration: 0.16,
            type: 'triangle',
            volume: 0.09 * v,
            delay: d + 0.03,
            wet: 0.1,
          }),
        );
        break;

      case 'notarize':
        // Embossed-seal crunch + gleaming ring
        this.playNoise(g, {
          kind: 'pink',
          duration: 0.045,
          volume: 0.2 * v,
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
          volume: 0.16 * v,
          delay: d,
          wet: 0.12,
        });
        this.playTone(g, {
          startFreq: 1175,
          endFreq: 1175,
          duration: 0.34,
          type: 'sine',
          volume: 0.09 * v,
          delay: d + 0.03,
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
        // Paper rip/shred sweep + bin thump
        this.playNoise(g, {
          kind: 'white',
          duration: 0.2,
          volume: 0.15 * v,
          delay: d,
          attack: 0.01,
          filterType: 'bandpass',
          filterFreq: 2600,
          filterEndFreq: 900,
          filterQ: 1.4,
          wet: 0.08,
        });
        this.playTone(g, {
          startFreq: 140,
          endFreq: 52,
          duration: 0.09,
          type: 'sine',
          volume: 0.14 * v,
          delay: d + 0.16,
          wet: 0.1,
        });
        break;

      case 'relic_ping':
        this.playTone(g, {
          startFreq: 1318.5,
          endFreq: 1318.5,
          duration: 0.12,
          type: 'sine',
          volume: 0.04 * v,
          delay: d,
          wet: 0.12,
        });
        this.playTone(g, {
          startFreq: 1975.5,
          endFreq: 1975.5,
          duration: 0.11,
          type: 'sine',
          volume: 0.03 * v,
          delay: d + 0.02,
          wet: 0.12,
        });
        break;

      case 'ui_click':
        this.playNoise(g, {
          kind: 'white',
          duration: 0.014,
          volume: 0.08 * v,
          delay: d,
          filterType: 'bandpass',
          filterFreq: jitter(2800, 0.08),
          filterQ: 2.5,
          wet: 0,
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
