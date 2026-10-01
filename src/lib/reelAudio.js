// Background loops for /reels, generated in the browser with the Web Audio
// API. Nothing is downloaded and nothing is anyone else's: every reel names a
// style and a seed, and makeTheme() turns that into its own key, chord
// progression, tempo, lead line and drum pattern, synthesised live as a tiny
// step sequencer. So each reel has a different loop, the "Original audio"
// line is literally true, and there is no licence to keep track of. A reel
// could still point at a real file later if a track is ever cleared for use.
//
// Browsers only let sound start after a user gesture, so the feed starts
// muted and the AudioContext is created lazily by setMuted(false).

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Deterministic PRNG, so the pre-render, the browser and every visit agree.
const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
// Four-bar progressions as scale degrees (0 = the key's root chord).
const PROGRESSIONS = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 0, 4], [5, 3, 0, 4], [0, 4, 3, 4], [0, 2, 3, 4]],
  minor: [[0, 5, 2, 6], [0, 6, 2, 5], [0, 3, 6, 5], [0, 5, 3, 6], [5, 6, 0, 4], [0, 2, 5, 6], [0, 6, 5, 6]],
};

// The character of each style; the seed decides everything else.
export const STYLES = {
  anthem: { mode: "major", bpm: [96, 112], drums: "four", padWave: "sawtooth", leadWave: "triangle", density: 0.55 },
  lofi: { mode: "minor", bpm: [66, 82], drums: "boombap", padWave: "triangle", leadWave: "sine", density: 0.3, seventh: true },
  pulse: { mode: "minor", bpm: [110, 124], drums: "techno", padWave: "sawtooth", leadWave: "square", density: 0.18 },
  arp: { mode: "minor", bpm: [118, 136], drums: "chip", padWave: "square", leadWave: "square", arp: true },
  ambient: { mode: "major", bpm: [50, 62], drums: null, padWave: "sine", leadWave: "sine", noLead: true, seventh: true },
  glitch: { mode: "minor", bpm: [126, 142], drums: "techno", padWave: "sawtooth", leadWave: "square", density: 0.65 },
  win: { mode: "major", bpm: [100, 118], drums: "four", padWave: "triangle", leadWave: "triangle", density: 0.5 },
};

const cache = new Map();

/** The theme for a reel's `music` ({ style, seed, name }) — same answer every time. */
export function themeFor(music) {
  const key = `${music.style}:${music.seed}`;
  if (cache.has(key)) return cache.get(key);
  const s = STYLES[music.style] || STYLES.lofi;
  const rnd = mulberry32(music.seed * 7919 + 17);
  const rootIdx = Math.floor(rnd() * 12);
  const root = 60 + rootIdx - (rootIdx > 6 ? 12 : 0); // chord roots between F#3 and F#4
  const scale = SCALES[s.mode];
  const prog = PROGRESSIONS[s.mode][Math.floor(rnd() * PROGRESSIONS[s.mode].length)];
  const note = (deg, octave = 0) => root + scale[deg % 7] + 12 * (Math.floor(deg / 7) + octave);
  const chords = prog.map((d) => {
    const chord = [note(d), note(d + 2), note(d + 4)];
    if (s.seventh) chord.push(note(d + 6));
    return chord;
  });
  const bass = prog.map((d) => note(d) - 12);
  const bpm = Math.round(s.bpm[0] + rnd() * (s.bpm[1] - s.bpm[0]));
  const lead = [];
  if (!s.arp && !s.noLead) {
    for (let i = 0; i < 16; i++) {
      const on = rnd() < (i % 4 === 0 ? s.density + 0.25 : s.density);
      let n = on ? note(Math.floor(rnd() * 7), 1) + (rnd() < 0.2 ? 12 : 0) : 0;
      if (n > 86) n -= 12;
      lead.push(n);
    }
  }
  const theme = {
    id: key,
    name: music.name,
    key: `${ROOTS[rootIdx]} ${s.mode}`,
    bpm,
    chords,
    bass,
    lead,
    arp: !!s.arp,
    leadWave: s.leadWave,
    padWave: s.padWave,
    drums: s.drums,
  };
  cache.set(key, theme);
  return theme;
}

let ctx = null;
let master = null;
let current = null; // { id, stop }
let wanted = null; // the music the feed wants playing, even while muted
let muted = true;
let noiseBuffer = null;

const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
/** useSyncExternalStore hooks: muted state, true on the server. */
export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const isMuted = () => muted;
export const isMutedServer = () => true;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.knee.value = 12;
  limiter.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(limiter).connect(ctx.destination);
  return ctx;
}

// --- voices ----------------------------------------------------------------

function tone(dest, freq, t, dur, { wave = "sine", gain = 0.1, attack = 0.01, release = 0.08, cutoff = 0 } = {}) {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.setValueAtTime(gain, Math.max(t + attack, t + dur - release));
  env.gain.linearRampToValueAtTime(0, t + dur);
  let node = osc;
  if (cutoff) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    osc.connect(filter);
    node = filter;
  }
  node.connect(env).connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noise(dest, t, dur, gain, highpass) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = highpass;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(env).connect(dest);
  src.start(t);
  src.stop(t + dur + 0.01);
}

function kick(dest, t, gain) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(env).connect(dest);
  osc.start(t);
  osc.stop(t + 0.3);
}

// --- sequencer -------------------------------------------------------------

function scheduleStep(theme, bus, t, step, stepDur) {
  const bars = theme.chords.length;
  const bar = Math.floor(step / 16) % bars;
  const beat = step % 16;
  const chord = theme.chords[bar];
  const drums = theme.drums;

  if (beat === 0) {
    const soft = !drums;
    chord.forEach((n, i) =>
      tone(bus, midi(n), t, stepDur * 16, {
        wave: theme.padWave,
        gain: theme.padWave === "sawtooth" ? 0.028 : theme.padWave === "square" ? 0.018 : 0.05,
        attack: soft ? 1.4 : 0.05,
        release: soft ? 1.6 : 0.35,
        cutoff: 1300 + i * 220,
      })
    );
  }

  const bassSteps = drums === "boombap" ? [0, 7, 8, 14] : drums ? [0, 4, 6, 8, 12, 14] : [0];
  if (bassSteps.includes(beat)) {
    tone(bus, midi(theme.bass[bar]), t, drums ? stepDur * 1.8 : stepDur * 16, {
      wave: drums === "chip" ? "square" : "sine",
      gain: drums === "chip" ? 0.06 : 0.14,
      attack: drums ? 0.005 : 0.8,
      release: drums ? 0.05 : 1,
      cutoff: 650,
    });
  }

  if (theme.arp) {
    const n = chord[beat % chord.length] + (beat % 8 >= 4 ? 12 : 0);
    tone(bus, midi(n), t, stepDur * 0.9, { wave: "square", gain: 0.032, attack: 0.002, release: 0.04, cutoff: 3400 });
  } else if (theme.lead.length) {
    const n = theme.lead[beat];
    if (n) {
      tone(bus, midi(n), t, stepDur * 1.7, {
        wave: theme.leadWave,
        gain: theme.leadWave === "square" ? 0.028 : 0.07,
        attack: 0.01,
        release: 0.12,
        cutoff: 2600,
      });
    }
  }

  if (drums === "four" || drums === "techno") {
    if (beat % 4 === 0) kick(bus, t, 0.45);
    if (drums === "techno" || beat % 2 === 1) noise(bus, t, 0.04, drums === "techno" && beat % 4 === 2 ? 0.11 : 0.05, 7000);
    if (beat === 4 || beat === 12) noise(bus, t, 0.14, 0.17, 1800);
  } else if (drums === "boombap") {
    if (beat === 0 || beat === 7 || beat === 10) kick(bus, t, 0.4);
    if (beat === 4 || beat === 12) noise(bus, t, 0.16, 0.15, 1500);
    if (beat % 2 === 0) noise(bus, t, 0.03, 0.035, 8000);
  } else if (drums === "chip") {
    if (beat % 4 === 0) kick(bus, t, 0.3);
    if (beat % 2 === 1) noise(bus, t, 0.03, 0.06, 9000);
    if (beat === 4 || beat === 12) noise(bus, t, 0.08, 0.13, 2500);
  }
}

function startLoop(theme) {
  const bus = ctx.createGain();
  bus.gain.value = 0;
  bus.connect(master);
  const stepDur = 60 / theme.bpm / 4;
  const steps = 16 * theme.chords.length;
  let step = 0;
  let nextTime = ctx.currentTime + 0.05;
  // Look-ahead scheduler: every 60ms, book everything due in the next 180ms.
  const timer = setInterval(() => {
    while (nextTime < ctx.currentTime + 0.18) {
      scheduleStep(theme, bus, nextTime, step, stepDur);
      nextTime += stepDur;
      step = (step + 1) % steps;
    }
  }, 60);
  bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.5);
  return () => {
    clearInterval(timer);
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 0.4);
    setTimeout(() => bus.disconnect(), 600);
  };
}

// --- public API --------------------------------------------------------------

/** Ask for a reel's music. Starts it if sound is on; otherwise remembered for unmute. */
export function play(music) {
  wanted = music;
  if (!ctx || muted) return;
  const theme = themeFor(music);
  if (current?.id === theme.id) return;
  current?.stop();
  current = { id: theme.id, stop: startLoop(theme) };
}

export function stop() {
  current?.stop();
  current = null;
  wanted = null;
}

/** Mute/unmute. Unmuting must happen inside a user gesture (click/tap/key). */
export async function setMuted(next) {
  muted = next;
  if (!next) {
    const c = ensureContext();
    if (!c) {
      muted = true;
      emit();
      return;
    }
    if (c.state === "suspended") await c.resume();
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setValueAtTime(master.gain.value, c.currentTime);
    master.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.3);
    if (wanted) {
      current?.stop();
      current = null;
      play(wanted);
    }
  } else if (ctx) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
    current?.stop();
    current = null;
  }
  emit();
}

/** Tab hidden/shown: pause the clock rather than keep scheduling. */
export function suspend() {
  ctx?.suspend();
}
export function resume() {
  if (ctx && !muted) ctx.resume();
}
