// Background loops for /reels, generated in the browser with the Web Audio
// API. Nothing is downloaded and nothing is anyone else's: every reel names a
// style and a seed, and themeFor() turns that into its own key, chord
// progression, tempo, lead line and drum pattern, synthesised live as a tiny
// step sequencer. So each reel has a different loop, the "Original audio"
// line is literally true, and there is no licence to keep track of. A reel
// could still point at a real file later if a track is ever cleared for use.
//
// The feed is unmuted by default. Browsers refuse to make sound before the
// visitor has interacted with the page, though, so until the first tap, click
// or key press the engine is "blocked": the music is queued and starts the
// instant unlock() runs inside a gesture. soundState() tells the UI which of
// "on" | "muted" | "blocked" it is in.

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
//   drums: "four" | "boombap" | "techno" | "chip" | "brush" | "heart" | null
//   arp:   { wave, every, octave } plays the chord's notes as an arpeggio
//   soft:  slow, swelling pads (default: whenever there are no drums)
export const STYLES = {
  anthem: { mode: "major", bpm: [96, 112], drums: "four", padWave: "sawtooth", leadWave: "triangle", density: 0.55 },
  lofi: { mode: "minor", bpm: [66, 82], drums: "boombap", padWave: "triangle", leadWave: "sine", density: 0.3, seventh: true },
  pulse: { mode: "minor", bpm: [110, 124], drums: "techno", padWave: "sawtooth", leadWave: "square", density: 0.18 },
  arp: { mode: "minor", bpm: [118, 136], drums: "chip", padWave: "square", leadWave: "square", arp: { wave: "square", every: 1, octave: 0 } },
  glitch: { mode: "minor", bpm: [126, 142], drums: "techno", padWave: "sawtooth", leadWave: "square", density: 0.65 },
  win: { mode: "major", bpm: [100, 118], drums: "four", padWave: "triangle", leadWave: "triangle", density: 0.5 },
  // Photo styles: each one is a different scene, not a different seed of the same pad.
  musicbox: { mode: "major", bpm: [74, 88], drums: null, padWave: "sine", leadWave: "sine", arp: { wave: "sine", every: 2, octave: 1 }, seventh: true },
  sunset: { mode: "major", bpm: [84, 96], drums: "boombap", padWave: "triangle", leadWave: "triangle", density: 0.38, seventh: true },
  dream: { mode: "major", bpm: [62, 74], drums: "brush", padWave: "triangle", leadWave: "sine", density: 0.22, seventh: true, soft: true },
  nocturne: { mode: "minor", bpm: [56, 68], drums: null, padWave: "triangle", leadWave: "sine", density: 0.2, seventh: true },
  cinematic: { mode: "minor", bpm: [66, 78], drums: "heart", padWave: "sawtooth", leadWave: "triangle", density: 0.12, soft: true },
  ambient: { mode: "major", bpm: [50, 62], drums: null, padWave: "sine", leadWave: "sine", noLead: true, seventh: true },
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
    style: music.style,
    key: `${ROOTS[rootIdx]} ${s.mode}`,
    bpm,
    chords,
    bass,
    lead,
    arp: s.arp || null,
    leadWave: s.leadWave,
    padWave: s.padWave,
    drums: s.drums,
    soft: s.soft ?? !s.drums,
  };
  cache.set(key, theme);
  return theme;
}

// --- engine state -------------------------------------------------------------

let ctx = null;
let master = null;
let current = null; // { id, stop }
let wanted = null; // the music the feed wants playing, even while muted or blocked
let muted = false; // the visitor's choice; false = they want sound
let noiseBuffer = null;

const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

/** useSyncExternalStore hooks. The snapshot is a string, so React can compare it. */
export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const supported = () => typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);

/**
 * "unsupported": this browser has no Web Audio · "muted": the visitor turned it off ·
 * "blocked": wanted, but the browser has not allowed sound yet · "on"
 */
export const soundState = () =>
  !supported() ? "unsupported" : muted ? "muted" : ctx && ctx.state === "running" ? "on" : "blocked";
/** What the server (and the pre-rendered HTML) assumes. */
export const soundStateServer = () => "blocked";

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
  ctx.addEventListener("statechange", () => {
    applyMaster();
    startWanted();
    emit();
  });
  return ctx;
}

function applyMaster() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, t + 0.3);
}

// Start the wanted loop if sound is allowed and wanted right now.
function startWanted() {
  if (!ctx || muted || ctx.state !== "running" || !wanted) return;
  const theme = themeFor(wanted);
  if (current?.id === theme.id) return;
  current?.stop();
  current = { id: theme.id, stop: startLoop(theme) };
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
    chord.forEach((n, i) =>
      tone(bus, midi(n), t, stepDur * 16, {
        wave: theme.padWave,
        gain: theme.padWave === "sawtooth" ? 0.028 : theme.padWave === "square" ? 0.018 : 0.05,
        attack: theme.soft ? 1.4 : 0.05,
        release: theme.soft ? 1.6 : 0.35,
        cutoff: 1300 + i * 220,
      })
    );
  }

  const bassSteps = drums === "boombap" ? [0, 7, 8, 14] : drums && drums !== "brush" && drums !== "heart" ? [0, 4, 6, 8, 12, 14] : [0];
  if (bassSteps.includes(beat)) {
    const held = !drums || drums === "brush" || drums === "heart";
    tone(bus, midi(theme.bass[bar]), t, held ? stepDur * 16 : stepDur * 1.8, {
      wave: drums === "chip" ? "square" : "sine",
      gain: drums === "chip" ? 0.06 : 0.14,
      attack: held ? 0.8 : 0.005,
      release: held ? 1 : 0.05,
      cutoff: 650,
    });
  }

  if (theme.arp) {
    if (beat % theme.arp.every === 0) {
      const n = chord[(beat / theme.arp.every) % chord.length] + (beat % 8 >= 4 ? 12 : 0) + 12 * theme.arp.octave;
      const bell = theme.arp.wave === "sine";
      tone(bus, midi(n), t, stepDur * (bell ? 3.2 : 0.9), {
        wave: theme.arp.wave,
        gain: bell ? 0.06 : 0.032,
        attack: 0.002,
        release: bell ? 0.5 : 0.04,
        cutoff: bell ? 5200 : 3400,
      });
    }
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
  } else if (drums === "brush") {
    if (beat % 2 === 1) noise(bus, t, 0.09, 0.03, 9500);
    if (beat === 4 || beat === 12) noise(bus, t, 0.2, 0.05, 3200);
  } else if (drums === "heart") {
    if (beat === 0 || beat === 10) kick(bus, t, 0.2);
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
    // If the page stalled (a busy main thread, a backgrounded tab), skip the
    // missed steps rather than playing them all back-to-back in a burst.
    if (nextTime < ctx.currentTime - 0.1) nextTime = ctx.currentTime + 0.05;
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

/**
 * Ask for a reel's music. It plays at once if the browser already allows
 * sound and the visitor has not muted; otherwise it is remembered and starts
 * on unlock() or unmuting.
 */
export function play(music) {
  wanted = music;
  // No AudioContext exists until unlock() runs inside a gesture; creating one
  // earlier only earns a console warning and a context that stays suspended.
  if (ctx) {
    if (ctx.state === "suspended" && !muted) ctx.resume().catch(() => {});
    startWanted();
  }
  emit();
}

/**
 * Call from a user gesture (tap, click, key press): it is what lets the
 * browser start sound. Resolves true once audio is running.
 */
export async function unlock() {
  const c = ensureContext();
  if (!c) return false;
  if (c.state === "suspended") {
    try {
      await c.resume();
    } catch {
      return false;
    }
  }
  startWanted();
  emit();
  return c.state === "running";
}

/** The visitor's mute choice. Unmuting inside a gesture also unlocks audio. */
export async function setMuted(next) {
  muted = next;
  if (muted) {
    applyMaster();
    current?.stop();
    current = null;
    emit();
    return;
  }
  const c = ensureContext();
  if (c) {
    if (c.state === "suspended") await c.resume().catch(() => {});
    applyMaster();
    startWanted();
  }
  emit();
}

/** Leaving the feed: silence it and forget everything, so the next visit starts fresh and unmuted. */
export function reset() {
  current?.stop();
  current = null;
  wanted = null;
  muted = false;
  if (ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0, t + 0.2);
    ctx.suspend().catch(() => {});
  }
  emit();
}

/** Tab hidden/shown: pause the clock rather than keep scheduling. */
export function suspend() {
  ctx?.suspend().catch(() => {});
}
export function resume() {
  if (ctx && !muted && wanted) ctx.resume().catch(() => {});
}
