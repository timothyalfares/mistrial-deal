import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../public/audio/trailer_mix.wav');
mkdirSync(dirname(OUT_PATH), { recursive: true });

const SAMPLE_RATE = 44100;
const DURATION = 30.0;
const NUM_SAMPLES = Math.floor(SAMPLE_RATE * DURATION);
const left = new Float32Array(NUM_SAMPLES);
const right = new Float32Array(NUM_SAMPLES);

// Deterministic noise generator so renders are reproducible
let rng = 0x51a7beef;
function rand() {
  rng = (rng + 0x6d2b79f5) | 0;
  let t = Math.imul(rng ^ (rng >>> 15), 1 | rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
}

function addSample(idx, l, r = l) {
  if (idx < 0 || idx >= NUM_SAMPLES) return;
  left[idx] += l;
  right[idx] += r;
}

// ── Instrument / SFX Synths ──────────────────────────────────────────────────

function addBassPluck(tSec, freq, dur = 0.36, gain = 0.24) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const f = freq * (1 + 0.015 * Math.exp(-t * 45));
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 7.2);
    const body = Math.sin(phase) * 0.72 + Math.sin(phase * 2) * 0.22 + Math.sin(phase * 3) * 0.06;
    const s = Math.tanh(body * 1.4) * env * gain;
    addSample(start + i, s, s * 0.96);
  }
}

function addBrushedSnare(tSec, gain = 0.09, dur = 0.14) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 22);
    const n = rand();
    lp = lp * 0.7 + n * 0.3;
    hp = n - lp;
    const s = hp * env * gain;
    addSample(start + i, s * 0.9, s * 1.1);
  }
}

function addRimClick(tSec, gain = 0.14) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(0.055 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 85);
    const s = (Math.sin(2 * Math.PI * 1650 * t) * 0.6 + rand() * 0.4) * env * gain;
    addSample(start + i, s * 1.05, s * 0.9);
  }
}

function addCardSlam(tSec, gain = 0.34) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(0.18 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const thump = Math.sin(2 * Math.PI * (145 * Math.exp(-t * 18) + 42) * t) * Math.exp(-t * 22);
    const snap = rand() * Math.exp(-t * 70) * 0.48;
    const s = Math.tanh((thump + snap) * 1.6) * gain;
    addSample(start + i, s, s);
  }
}

function addGavelCrack(tSec, gain = 0.52, heavy = false) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor((heavy ? 1.05 : 0.36) * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const sub = heavy
      ? Math.sin(2 * Math.PI * (82 * Math.exp(-t * 9) + 46) * t) * Math.exp(-t * 4.5) * 0.72
      : 0;
    const wood =
      Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 24) * 0.55 +
      Math.sin(2 * Math.PI * 490 * t) * Math.exp(-t * 36) * 0.28 +
      Math.sin(2 * Math.PI * 96 * t) * Math.exp(-t * 12) * 0.65;
    const crack = rand() * Math.exp(-t * 88) * 0.72;
    const s = Math.tanh((sub + wood + crack) * 1.75) * gain;
    addSample(start + i, s, s);
  }
  if (heavy) {
    // Subtle courtroom hall tail (early reflections)
    const delays = [0.055, 0.11, 0.185, 0.27, 0.39, 0.52, 0.68];
    delays.forEach((d, idx) => {
      const atten = Math.pow(0.62, idx + 1) * 0.36 * gain;
      const dStart = Math.floor((tSec + d) * SAMPLE_RATE);
      const dLen = Math.floor(0.28 * SAMPLE_RATE);
      for (let i = 0; i < dLen; i++) {
        const t = i / SAMPLE_RATE;
        const echo = (Math.sin(2 * Math.PI * 135 * t) * 0.45 + rand() * 0.35) * Math.exp(-t * 9) * atten;
        addSample(dStart + i, idx % 2 === 0 ? echo * 1.15 : echo * 0.8, idx % 2 === 0 ? echo * 0.8 : echo * 1.15);
      }
    });
  }
}

function addBrassStab(tSec, freqs, dur = 0.26, gain = 0.16) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.015) * Math.exp(-t * 6.5);
    let mix = 0;
    for (const f of freqs) {
      mix +=
        Math.sin(2 * Math.PI * f * t) * 0.5 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.3 +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.2;
    }
    mix = Math.tanh((mix / freqs.length) * 2.1) * env * gain;
    addSample(start + i, mix * 1.04, mix * 0.96);
  }
}

function addGotchaChime(tSec) {
  addBrassStab(tSec, [392, 493.88, 587.33], 0.32, 0.2);
  addBrassStab(tSec + 0.09, [523.25, 659.25, 783.99], 0.48, 0.22);
  addCardSlam(tSec, 0.38);
}

function addStampThwump(tSec, gain = 0.36) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(0.2 * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const f = 180 * Math.exp(-t * 25) + 48;
    const s = (Math.sin(2 * Math.PI * f * t) * 0.8 + rand() * Math.exp(-t * 60) * 0.45) * Math.exp(-t * 18) * gain;
    addSample(start + i, s, s);
  }
}

function addPaperRip(tSec, dur = 0.24, gain = 0.16) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.sin((i / len) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 95));
    const s = rand() * env * gain;
    addSample(start + i, s * 0.8, s * 1.2);
  }
}

function addCircusSwell(tSec, dur = 1.1) {
  const start = Math.floor(tSec * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let p = 0;
  for (let i = 0; i < len; i++) {
    const frac = i / len;
    const t = i / SAMPLE_RATE;
    const f = 220 + frac * 440;
    p += (2 * Math.PI * f) / SAMPLE_RATE;
    const env = Math.pow(frac, 1.5) * (1 - Math.pow(frac, 8));
    const s = (Math.sin(p) * 0.55 + Math.sin(p * 1.5) * 0.25 + rand() * 0.15) * env * 0.16;
    addSample(start + i, s, s);
  }
}

function addVictoryChord(tSec) {
  addBrassStab(tSec, [261.63, 329.63, 392.0], 0.18, 0.18);
  addBrassStab(tSec + 0.11, [329.63, 392.0, 493.88], 0.2, 0.2);
  addBrassStab(tSec + 0.22, [392.0, 493.88, 587.33, 783.99], 0.72, 0.24);
}

// ── 128 BPM Jazz-Noir Walking Bass & Brushed Drums ───────────────────────────
const BEAT = 60 / 128; // 0.46875s
// Dm7 -> G7 -> Cm7 -> A7 walking noir pattern (MIDI-ish Hz)
const WALKING_BASS = [
  73.42, 87.31, 98.0, 103.83, // D2 F2 G2 Ab2
  110.0, 98.0, 82.41, 65.41,  // A2 G2 E2 C2
  73.42, 82.41, 87.31, 92.5,  // D2 E2 F2 F#2
  98.0, 110.0, 82.41, 69.3,   // G2 A2 E2 Db2
];

function isMusicActive(t) {
  // Dead silence stops right before major punchlines!
  if (t < 3.0) return false;
  if (t >= 18.85 && t < 19.25) return false;
  if (t >= 25.55 && t < 26.0) return false;
  if (t >= 28.4) return false;
  return true;
}

let beatIdx = 0;
for (let t = 3.0; t < 28.5; t += BEAT) {
  if (isMusicActive(t)) {
    const doubleTime = t >= 19.25 && t < 23.0;
    const freq = WALKING_BASS[beatIdx % WALKING_BASS.length];
    addBassPluck(t, freq, doubleTime ? 0.22 : 0.34, doubleTime ? 0.26 : 0.21);
    if (doubleTime) {
      addBassPluck(t + BEAT * 0.5, freq * 1.5, 0.16, 0.16);
    }
    if (beatIdx % 2 === 1) {
      addBrushedSnare(t, doubleTime ? 0.14 : 0.085, 0.12);
    } else {
      addRimClick(t, 0.09);
    }
    // Swing offbeat brush tick
    addBrushedSnare(t + BEAT * 0.66, 0.045, 0.06);
  }
  beatIdx += 1;
}

// ── Frame-Accurate Synced Trailer SFX Hits ───────────────────────────────────
// Scene 1 (0:00-0:03): Cold open — Eat the Evidence slam + Gary cut
addBassPluck(0.05, 73.42, 0.6, 0.28);
addCardSlam(0.12, 0.44);
addStampThwump(0.55, 0.34);
addGavelCrack(1.55, 0.42); // Hard cut to Gary quote

// Scene 2 (0:03-0:06): 2 punchy 1.5s witnesses (Brenda @ 3.0s, Trevor @ 4.5s)
addGavelCrack(3.0, 0.36);
addGavelCrack(4.5, 0.36);
addBrassStab(3.0, [293.66, 349.23, 440], 0.25, 0.15);
addBrassStab(4.5, [329.63, 392.0, 493.88], 0.25, 0.14);

// Scene 3 (0:06-0:10): 4 Archetype card flips
[6.0, 7.0, 8.0, 9.0].forEach((ts, i) => {
  addCardSlam(ts, 0.34);
  const chords = [
    [293.66, 369.99, 440],
    [329.63, 415.3, 493.88],
    [246.94, 293.66, 369.99],
    [349.23, 440, 523.25],
  ];
  addBrassStab(ts, chords[i], 0.22, 0.16);
});

// Scene 4 (0:10-0:15): GOTCHA! + Witness Cracked
addCardSlam(10.2, 0.28);
addCardSlam(11.0, 0.28);
addGotchaChime(12.0);
addStampThwump(13.1, 0.42);
addPaperRip(13.15, 0.18, 0.15);

// Scene 5 (0:15-0:19): Drama 100 -> TOTAL CIRCUS! + Breaking News flash
addCardSlam(15.2, 0.28);
addCardSlam(15.9, 0.28);
addCircusSwell(16.0, 1.05);
addBrassStab(17.0, [261.63, 311.13, 392, 466.16], 0.45, 0.22);
addStampThwump(17.05, 0.45);
addRimClick(17.85, 0.22); // camera flash double-click
addRimClick(17.98, 0.22);

// Scene 6 (0:19-0:23): SANCTIONED #1 -> Burn the Docket (20.6s!) -> Boss Twist flashes
addGavelCrack(19.15, 0.62);
addStampThwump(19.25, 0.48);
addBrassStab(19.25, [138.59, 196.0, 277.18], 0.42, 0.22); // crunchy dark diminished hit
addCardSlam(20.6, 0.4);
addStampThwump(20.65, 0.44);
addPaperRip(20.68, 0.24, 0.18);
[21.4, 21.93, 22.46].forEach((ts) => addStampThwump(ts, 0.34));

// Scene 7 (0:23-0:26): 4 staggered stat pops matching delayFrames (4, 14, 24, 34)
[23.13, 23.47, 23.8, 24.13].forEach((ts) => addRimClick(ts, 0.2));

// Scene 8 (0:26-0:30): End Card synced on-frame (26.0s start, 27.13s stamp, 29.43s heavy gavel)
addCardSlam(26.0, 0.42);
addCardSlam(26.15, 0.32);
addCardSlam(26.3, 0.32);
addVictoryChord(26.35);
addStampThwump(27.13, 0.44);
addGavelCrack(29.43, 0.72, true); // Heavy courtroom hall gavel loops seamlessly into 0:00!

// ── Subtle Global Room Reverb (Schroeder-style stereo comb delays, ~14% wet) ─
const revL = new Float32Array(NUM_SAMPLES);
const revR = new Float32Array(NUM_SAMPLES);
const taps = [
  { d: Math.floor(0.031 * SAMPLE_RATE), g: 0.22 },
  { d: Math.floor(0.059 * SAMPLE_RATE), g: 0.16 },
  { d: Math.floor(0.103 * SAMPLE_RATE), g: 0.11 },
  { d: Math.floor(0.163 * SAMPLE_RATE), g: 0.08 },
];
for (const { d, g } of taps) {
  for (let i = d; i < NUM_SAMPLES; i++) {
    revL[i] += right[i - d] * g;
    revR[i] += left[i - d] * g;
  }
}
for (let i = 0; i < NUM_SAMPLES; i++) {
  left[i] = left[i] * 0.92 + revL[i] * 0.22;
  right[i] = right[i] * 0.92 + revR[i] * 0.22;
}

// ── Soft Limiter + Stereo 16-bit PCM WAV Export ──────────────────────────────
const dataBytes = NUM_SAMPLES * 2 * 2;
const buf = Buffer.alloc(44 + dataBytes);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataBytes, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(2, 22); // Stereo
buf.writeUInt32LE(SAMPLE_RATE, 24);
buf.writeUInt32LE(SAMPLE_RATE * 2 * 2, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataBytes, 40);

for (let i = 0; i < NUM_SAMPLES; i++) {
  const l = Math.max(-0.98, Math.min(0.98, Math.tanh(left[i] * 1.1)));
  const r = Math.max(-0.98, Math.min(0.98, Math.tanh(right[i] * 1.1)));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}

writeFileSync(OUT_PATH, buf);
console.log(`Generated ${OUT_PATH} (${(buf.length / 1024 / 1024).toFixed(2)} MB, ${DURATION}s @ ${SAMPLE_RATE}Hz)`);
