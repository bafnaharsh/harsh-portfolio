// Background loops for /reels, generated in the browser with the Web Audio
// API. Nothing is downloaded and nothing is anyone else's: each theme is a
// small step-sequencer pattern (chords, bass, lead, drums) synthesised live,
// so the "Original audio" line in every reel is literally true and there is
// no licence to keep track of. A reel can still point at a real file later
// via its `music` field if a track is ever cleared for use.
//
// Browsers only let sound start after a user gesture, so the feed starts
// muted and the AudioContext is created lazily by setMuted(false).

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Each theme: tempo, one chord per bar (MIDI numbers), a bass note per bar,
// a 16-step lead pattern (0 = rest) or `arp: true`, oscillator shapes and a
// drum style. Four bars loop.
export const THEMES = {
  anthem: {
    name: "sunrise anthem", key: "C major", bpm: 100,
    chords: [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]], bass: [48, 55, 57, 53],
    lead: [72, 76, 79, 76, 74, 79, 74, 71, 72, 76, 79, 76, 77, 81, 84, 81],
    leadWave: "triangle", padWave: "sawtooth", drums: "four",
  },
  lofi: {
    name: "late-night lofi", key: "A minor", bpm: 74,
    chords: [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 66], [60, 64, 67, 71]], bass: [45, 50, 43, 48],
    lead: [76, 0, 79, 0, 77, 0, 0, 76, 74, 0, 76, 0, 0, 72, 0, 0],
    leadWave: "sine", padWave: "triangle", drums: "boombap",
  },
  pulse: {
    name: "deep pulse", key: "D minor", bpm: 118,
    chords: [[62, 65, 69], [62, 65, 69], [65, 69, 72], [60, 65, 69]], bass: [38, 38, 41, 36],
    lead: [0, 0, 74, 0, 0, 0, 0, 0, 0, 0, 77, 0, 0, 0, 74, 0],
    leadWave: "square", padWave: "sawtooth", drums: "techno",
  },
  arp: {
    name: "8-bit arp", key: "E minor", bpm: 128,
    chords: [[64, 67, 71], [69, 72, 76], [67, 71, 74], [71, 74, 78]], bass: [40, 45, 43, 47],
    arp: true, leadWave: "square", padWave: "square", drums: "chip",
  },
  ambient: {
    name: "slow light", key: "F major", bpm: 56,
    chords: [[65, 69, 72, 76], [69, 72, 76, 79], [67, 71, 74, 77], [72, 76, 79, 83]], bass: [41, 45, 43, 48],
    lead: [], leadWave: "sine", padWave: "sine", drums: null,
  },
  glitch: {
    name: "stack glitch", key: "G minor", bpm: 132,
    chords: [[67, 70, 74], [67, 70, 74], [70, 74, 77], [65, 70, 74]], bass: [43, 43, 46, 41],
    lead: [79, 82, 79, 86, 0, 82, 0, 79, 77, 0, 79, 0, 82, 0, 0, 0],
    leadWave: "square", padWave: "sawtooth", drums: "techno",
  },
  win: {
    name: "level up", key: "G major", bpm: 108,
    chords: [[67, 71, 74], [71, 74, 78], [74, 78, 81], [72, 76, 79]], bass: [43, 47, 50, 48],
    lead: [79, 83, 86, 91, 0, 0, 86, 0, 83, 86, 91, 95, 0, 0, 0, 0],
    leadWave: "triangle", padWave: "triangle", drums: "four",
  },
};

let ctx = null;
let master = null;
let current = null; // { id, stop }
let wanted = null; // theme the feed wants playing, even while muted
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
export const isSupported = () => typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);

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

/** Ask for a theme. Starts it if sound is on; otherwise remembered for unmute. */
export function play(themeId) {
  wanted = themeId;
  if (!ctx || muted) return;
  if (current?.id === themeId) return;
  current?.stop();
  const theme = THEMES[themeId];
  current = theme ? { id: themeId, stop: startLoop(theme) } : null;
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
    if (wanted && current?.id !== wanted) {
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
