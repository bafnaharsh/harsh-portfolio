// Background loops for /reels, generated in the browser with the Web Audio
// API. Nothing is downloaded and nothing is anyone else's: every reel names a
// style and a seed, and themeFor() turns that into its own key, chord
// progression, tempo and melody. Each STYLE is a different little band, not a
// different note set: its own instruments (Rhodes, acid bass, 808, FM bells,
// strings, plucks...), rhythm grid, swing and effects, so two reels never
// sound like variations of one pad. A reel could still point at a real audio
// file later if a track is ever cleared for use.
//
// The feed is unmuted by default. Browsers refuse to make sound before the
// visitor has interacted with the page, though, so until the first tap, click
// or key press the engine is "blocked": the music is queued and starts the
// instant unlock() runs inside a gesture. soundState() tells the UI which of
// "unsupported" | "muted" | "blocked" | "on" it is in.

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
const PENTA = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10] };
// Four-bar progressions as scale degrees (0 = the key's root chord).
const PROGRESSIONS = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 0, 4], [5, 3, 0, 4], [0, 4, 3, 4], [0, 2, 3, 4]],
  minor: [[0, 5, 2, 6], [0, 6, 2, 5], [0, 3, 6, 5], [0, 5, 3, 6], [5, 6, 0, 4], [0, 2, 5, 6], [0, 6, 5, 6]],
};

// A style is a band. Patterns are 16-step strings (one bar): "." rest, "x" hit,
// "X" accent; hat "o" open / "r" roll; snare "g" ghost note. `level` evens out
// loudness between styles; `swing` pushes the off-beats late.
export const STYLES = {
  synthwave: {
    mode: "minor", bpm: [98, 108], level: 1,
    pad: { inst: "super", g: 0.03, cut: 1900 },
    bass: { inst: "pulse", pat: "x.xxx.xxx.xxx.xx", g: 0.13 },
    lead: { inst: "saw", type: "arp", dir: "updown", every: 1, oct: 1, g: 0.034 },
    drums: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
    fx: { echo: 0.28, verb: 0.2 },
  },
  lofi: {
    mode: "minor", bpm: [70, 80], swing: 0.3, seventh: true, level: 0.85,
    comp: { inst: "rhodes", pat: "x.....x..x......", g: 0.085 },
    bass: { inst: "sub", pat: "x.....x..x......", g: 0.2 },
    lead: { inst: "rhodes", type: "walk", density: 0.2, oct: 1, g: 0.06 },
    drums: { kick: "x.....x..x......", snare: "....g...x...g...", hat: "x.x.x.x.x.x.x.xx", crackle: 1 },
    fx: { echo: 0.14, verb: 0.3 },
  },
  acid: {
    mode: "minor", bpm: [122, 128], level: 1,
    comp: { inst: "stab", pat: "..x.............", g: 0.05 },
    bass: { inst: "acid", pat: "xx.xx.x.xx.xx.xX", g: 0.11 },
    drums: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..o...o...o...o.", shaker: "xxxxxxxxxxxxxxxx" },
    fx: { echo: 0.2, verb: 0.08 },
  },
  house: {
    mode: "minor", bpm: [120, 124], seventh: true, level: 1,
    comp: { inst: "piano", pat: "..x...x...x...x.", g: 0.075 },
    bass: { inst: "sub", pat: "x.x.x.x.x.x.x.x.", g: 0.19 },
    lead: { inst: "bell", type: "sparse", density: 0.09, oct: 1, g: 0.05 },
    drums: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..o...o...o...o.", shaker: "x.x.x.x.x.x.x.x." },
    fx: { echo: 0.2, verb: 0.18 },
  },
  chip: {
    mode: "major", bpm: [132, 144], level: 0.9,
    bass: { inst: "tri", pat: "x.x.x.x.x.x.x.x.", g: 0.22 },
    lead: { inst: "pulse", type: "arp", dir: "updown", every: 1, oct: 1, g: 0.035 },
    drums: { kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
    fx: { echo: 0.1, verb: 0 },
  },
  trap: {
    mode: "minor", bpm: [138, 146], level: 1,
    pad: { inst: "soft", g: 0.04 },
    bass: { inst: "e808", pat: "x.......x..x....", g: 0.34 },
    lead: { inst: "bell", type: "sparse", density: 0.13, oct: 2, g: 0.05 },
    drums: { kick: "x.......x..x....", clap: "........x.......", hat: "xxrxxxrxxxrxxrrx" },
    fx: { echo: 0.25, verb: 0.3 },
  },
  dnb: {
    mode: "minor", bpm: [170, 176], level: 0.95,
    pad: { inst: "soft", g: 0.034 },
    bass: { inst: "reese", pat: "x.....x...x.....", g: 0.14 },
    drums: { kick: "x.........x.....", snare: "....x.......x..g", hat: "x.x.x.x.x.x.x.x." },
    fx: { echo: 0.1, verb: 0.2 },
  },
  funk: {
    mode: "minor", bpm: [100, 108], swing: 0.16, seventh: true, level: 1,
    comp: { inst: "clav", pat: "x..x..x...x..x.x", g: 0.06 },
    bass: { inst: "slap", pat: "x..x.xx...x.xx.x", g: 0.2 },
    lead: { inst: "pluck", type: "sparse", density: 0.12, oct: 1, g: 0.06 },
    drums: { kick: "x.....x...x.....", snare: "....x..g....x..g", hat: "x.xxx.xxx.xxx.xx" },
    fx: { echo: 0.1, verb: 0.1 },
  },
  idm: {
    mode: "minor", bpm: [112, 128], level: 0.95,
    bass: { inst: "sub", pat: "x...x..x...x..x.", g: 0.16 },
    lead: { inst: "blip", type: "glitch", density: 0.4, oct: 1, g: 0.05 },
    drums: { kick: "x..x..x...x.x...", snare: "....x..g..g.x..g", hat: "x.xx.x.xx.x.xxx.", glitch: 1 },
    fx: { echo: 0.3, verb: 0.15 },
  },
  techno: {
    mode: "minor", bpm: [126, 132], level: 1,
    comp: { inst: "dubstab", pat: "..x...x...x...x.", g: 0.07 },
    bass: { inst: "sub", pat: ".x..x..x.x..x..x", g: 0.2 },
    drums: { kick: "x...x...x...x...", hat: "..o...o...o...o.", clap: "....x.......x...", shaker: "xxxxxxxxxxxxxxxx" },
    fx: { echo: 0.32, verb: 0.22 },
  },
  orchestra: {
    mode: "major", bpm: [90, 100], level: 1.1,
    pad: { inst: "strings", g: 0.04, attack: 0.5 },
    lead: { inst: "harp", type: "arp", dir: "up", every: 2, oct: 1, g: 0.07 },
    bass: { inst: "sub", pat: "x...............", g: 0.18 },
    drums: { timp: "x.......x.x.....", cym: "x..............." },
    fx: { echo: 0.14, verb: 0.45 },
  },
  bossa: {
    mode: "major", bpm: [118, 128], seventh: true, level: 0.9,
    comp: { inst: "nylon", pat: "x..x..x...x..x..", g: 0.1 },
    bass: { inst: "walk", pat: "x...x...x...x...", g: 0.2 },
    lead: { inst: "nylon", type: "sparse", density: 0.12, oct: 1, g: 0.09 },
    drums: { rim: "x..x..x...x..x..", shaker: "x.x.x.x.x.x.x.x.", kick: "x..x....x..x...." },
    fx: { echo: 0.12, verb: 0.2 },
  },
  sunset: {
    mode: "major", bpm: [84, 94], swing: 0.12, seventh: true, level: 1.15,
    pad: { inst: "soft", g: 0.025, attack: 1 },
    comp: { inst: "rhodes", pat: "x.......x.......", g: 0.07 },
    lead: { inst: "flute", type: "sparse", density: 0.1, oct: 1, g: 0.07 },
    bass: { inst: "sub", pat: "x.......x.......", g: 0.17 },
    drums: { shaker: "x.x.x.x.x.x.x.x.", rim: "....x.......x..." },
    fx: { echo: 0.25, verb: 0.35 },
  },
  musicbox: {
    mode: "major", bpm: [74, 88], seventh: true, level: 1.4,
    lead: { inst: "bell", type: "arp", dir: "up", every: 2, oct: 2, g: 0.07 },
    pad: { inst: "soft", g: 0.02, attack: 1.2 },
    fx: { echo: 0.32, verb: 0.4 },
  },
  dream: {
    mode: "major", bpm: [62, 70], seventh: true, level: 1.15,
    pad: { inst: "shimmer", g: 0.04, attack: 1.4 },
    lead: { inst: "flute", type: "sparse", density: 0.1, oct: 1, g: 0.07 },
    drums: { hat: "x...x...x...x...", brush: "....x.......x..." },
    fx: { echo: 0.38, verb: 0.55 },
  },
  nocturne: {
    mode: "minor", bpm: [56, 64], seventh: true, level: 1.3,
    comp: { inst: "roll", pat: "x...............", g: 0.1 },
    lead: { inst: "piano", type: "walk", density: 0.08, oct: 2, g: 0.09 },
    bass: { inst: "sub", pat: "x...............", g: 0.17 },
    fx: { echo: 0.18, verb: 0.5, rain: 0.5 },
  },
  cinematic: {
    mode: "minor", bpm: [64, 72], level: 1.1,
    pad: { inst: "strings", g: 0.05, attack: 1.8, cut: 900 },
    drums: { timp: "x.........x.....", cym: "x..............." },
    lead: { inst: "bell", type: "bells", density: 0.04, oct: 0, g: 0.05 },
    bass: { inst: "sub", pat: "x...............", g: 0.22 },
    fx: { echo: 0.22, verb: 0.6 },
  },
  ambient: {
    mode: "major", bpm: [50, 58], seventh: true, level: 1.6,
    pad: { inst: "drone", g: 0.05, attack: 2 },
    lead: { inst: "bell", type: "bells", density: 0.025, oct: 2, g: 0.04 },
    fx: { echo: 0.3, verb: 0.65, rain: 0.25 },
  },
};

const cache = new Map();

// A four-bar melody (spb * bars steps; 0 = rest) built from the style's rules.
function makeLead(spec, chords, rnd, root, mode, spb) {
  const L = spec.lead;
  const total = spb * chords.length;
  const out = new Array(total).fill(0);
  if (!L) return out;
  const clamp = (n) => {
    while (n > 86) n -= 12;
    while (n < 48) n += 12;
    return n;
  };
  if (L.type === "arp") {
    const every = L.every || 1;
    for (let bar = 0; bar < chords.length; bar++) {
      const chord = chords[bar];
      const seq = L.dir === "updown" ? [...chord, ...chord.slice(1, -1).reverse()] : chord;
      for (let i = 0, k = 0; i < spb; i += every, k++) out[bar * spb + i] = clamp(seq[k % seq.length] + 12 * (L.oct || 0));
    }
    return out;
  }
  const penta = PENTA[mode];
  let deg = Math.floor(rnd() * penta.length);
  let hold = 0;
  for (let i = 0; i < total; i++) {
    if (hold > 0) {
      hold--;
      continue;
    }
    const onBeat = (i % spb) % 4 === 0;
    const p = L.type === "glitch" ? L.density : onBeat ? L.density * 2.4 : L.density;
    if (rnd() >= p) continue;
    if (L.type === "walk") deg += rnd() < 0.5 ? 1 : -1;
    else deg = Math.floor(rnd() * penta.length * 2);
    const oct = Math.floor(deg / penta.length);
    const n = root + penta[((deg % penta.length) + penta.length) % penta.length] + 12 * (oct + (L.oct || 0));
    out[i] = clamp(L.type === "glitch" && rnd() < 0.3 ? n + 12 : n);
    hold = L.type === "bells" ? spb : L.type === "walk" ? 1 : 0;
  }
  return out;
}

/** The theme for a reel's `music` ({ style, seed, name }): same answer every time. */
export function themeFor(music) {
  const key = `${music.style}:${music.seed}`;
  if (cache.has(key)) return cache.get(key);
  const spec = STYLES[music.style] || STYLES.lofi;
  const rnd = mulberry32(music.seed * 7919 + 17);
  const rootIdx = Math.floor(rnd() * 12);
  const root = 60 + rootIdx - (rootIdx > 6 ? 12 : 0); // chord roots between F#3 and F#4
  const scale = SCALES[spec.mode];
  const prog = PROGRESSIONS[spec.mode][Math.floor(rnd() * PROGRESSIONS[spec.mode].length)];
  const noteAt = (deg, octave = 0) => root + scale[deg % 7] + 12 * (Math.floor(deg / 7) + octave);
  const chords = prog.map((d) => {
    const chord = [noteAt(d), noteAt(d + 2), noteAt(d + 4)];
    if (spec.seventh) chord.push(noteAt(d + 6));
    return chord;
  });
  const bpm = Math.round(spec.bpm[0] + rnd() * (spec.bpm[1] - spec.bpm[0]));
  const spb = 16;
  const theme = {
    id: key,
    name: music.name,
    style: music.style,
    key: `${ROOTS[rootIdx]} ${spec.mode}`,
    bpm,
    chords,
    bass: prog.map((d) => noteAt(d) - 12),
    lead: makeLead(spec, chords, rnd, root, spec.mode, spb),
    spec,
    spb,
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
let irBuffer = null;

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

// --- instruments --------------------------------------------------------------
// Every voice plays at time t into the loop's buses `io` (dry, echo send,
// reverb send); `fx` says whether the voice feeds the style's echo / reverb.

const noiseSource = (t, dur) => {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur);
  return src;
};
const osc = (type, f, t, dur) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.start(t);
  o.stop(t + dur);
  return o;
};
const filt = (type, f, q = 0.7) => {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
};
// Filter cutoff from `a` at time t to `b` after `dur` seconds.
const sweep = (filter, t, a, b, dur) => {
  filter.frequency.setValueAtTime(a, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(b, 20), t + dur);
};
const gainEnv = (t, peak, attack, hold, release) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  return g;
};
const decayEnv = (t, peak, decay) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  return g;
};
const send = (node, io, fx = {}) => {
  node.connect(io.bus);
  if (fx.echo) node.connect(io.echoIn);
  if (fx.verb) node.connect(io.verbIn);
};

const V = {
  pluck(io, t, f, { wave = "triangle", g = 0.1, decay = 0.4, cut = 2500, bright = 3, fx } = {}) {
    const o = osc(wave, f, t, decay + 0.1);
    const lp = filt("lowpass", cut);
    sweep(lp, t, Math.min(cut * bright, 12000), cut, decay * 0.6);
    const a = decayEnv(t, g, decay);
    o.connect(lp).connect(a);
    send(a, io, fx);
  },
  bell(io, t, f, { g = 0.06, decay = 1.4, ratio = 3.5, index = 2.4, fx } = {}) {
    const c = osc("sine", f, t, decay + 0.1);
    const m = osc("sine", f * ratio, t, decay + 0.1);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * index, t);
    mg.gain.exponentialRampToValueAtTime(1, t + decay * 0.7);
    m.connect(mg).connect(c.frequency);
    const a = decayEnv(t, g, decay);
    c.connect(a);
    send(a, io, fx);
  },
  rhodes(io, t, f, { g = 0.08, decay = 1.3, fx } = {}) {
    const a = decayEnv(t, g, decay);
    [[1, 1], [2, 0.3], [1.004, 0.5]].forEach(([r, amt]) => {
      const x = ctx.createGain();
      x.gain.value = amt;
      osc("sine", f * r, t, decay + 0.1).connect(x).connect(a);
    });
    send(a, io, fx);
  },
  piano(io, t, f, { g = 0.09, decay = 1.6, fx } = {}) {
    const lp = filt("lowpass", 700);
    sweep(lp, t, 3800, 700, decay * 0.5);
    const a = decayEnv(t, g, decay);
    [["triangle", 1, 1], ["sine", 2, 0.35], ["sine", 3, 0.15]].forEach(([w, r, amt]) => {
      const x = ctx.createGain();
      x.gain.value = amt;
      osc(w, f * r, t, decay + 0.1).connect(x).connect(lp);
    });
    lp.connect(a);
    send(a, io, fx);
  },
  nylon(io, t, f, { g = 0.1, decay = 0.7, fx } = {}) {
    this.pluck(io, t, f, { wave: "triangle", g, decay, cut: 1800, bright: 2.2, fx });
  },
  harp(io, t, f, { g = 0.07, decay = 1.0, fx } = {}) {
    this.pluck(io, t, f, { wave: "sine", g, decay, cut: 4000, bright: 1.5, fx });
    this.pluck(io, t, f * 2, { wave: "sine", g: g * 0.3, decay: decay * 0.5, cut: 6000, bright: 1.2, fx });
  },
  clav(io, t, f, { g = 0.06, fx } = {}) {
    this.pluck(io, t, f, { wave: "square", g, decay: 0.16, cut: 1600, bright: 4, fx });
  },
  stab(io, t, f, { g = 0.05, fx } = {}) {
    this.pluck(io, t, f, { wave: "sawtooth", g, decay: 0.22, cut: 1400, bright: 3.5, fx });
  },
  dubstab(io, t, f, { g = 0.07, fx } = {}) {
    this.pluck(io, t, f, { wave: "square", g, decay: 0.3, cut: 900, bright: 2.5, fx: { ...fx, echo: 1 } });
  },
  flute(io, t, f, { g = 0.06, dur = 0.7, fx } = {}) {
    const o = osc("sine", f, t, dur + 0.2);
    const lfo = osc("sine", 5.2, t, dur + 0.2);
    const lg = ctx.createGain();
    lg.gain.value = f * 0.006;
    lfo.connect(lg).connect(o.frequency);
    const a = gainEnv(t, g, 0.09, dur * 0.5, dur * 0.5);
    o.connect(a);
    const bg = gainEnv(t, g * 0.18, 0.05, dur * 0.4, dur * 0.4);
    noiseSource(t, dur + 0.2).connect(filt("bandpass", f * 2, 2)).connect(bg);
    send(a, io, fx);
    send(bg, io, fx);
  },
  blip(io, t, f, { g = 0.05, fx } = {}) {
    const o = osc(Math.random() < 0.5 ? "square" : "sine", f * (Math.random() < 0.3 ? 2 : 1), t, 0.1);
    const a = decayEnv(t, g, 0.07);
    o.connect(a);
    send(a, io, fx);
  },
  saw(io, t, f, { g = 0.035, dur = 0.2, fx } = {}) {
    const a = gainEnv(t, g, 0.005, dur * 0.4, dur * 0.6);
    osc("sawtooth", f, t, dur + 0.05).connect(filt("lowpass", 3200)).connect(a);
    send(a, io, fx);
  },
  pulse(io, t, f, { g = 0.035, dur = 0.12, fx } = {}) {
    const a = gainEnv(t, g, 0.003, dur * 0.3, dur * 0.7);
    osc("square", f, t, dur + 0.04).connect(a);
    send(a, io, fx);
  },
  // sustained chords
  padChord(io, t, notes, dur, { wave = "sawtooth", voices = 3, spread = 9, attack = 0.6, release = 0.9, cut = 1400, g = 0.03, vib = 0, fx } = {}) {
    const lp = filt("lowpass", cut);
    lp.frequency.setValueAtTime(cut * 0.5, t);
    lp.frequency.linearRampToValueAtTime(cut, t + attack);
    const a = gainEnv(t, g, attack, Math.max(0, dur - attack), release);
    notes.forEach((n) => {
      for (let v = 0; v < voices; v++) {
        const o = osc(wave, midi(n), t, dur + release + 0.1);
        o.detune.value = voices === 1 ? 0 : (v / (voices - 1) - 0.5) * 2 * spread;
        if (vib) {
          const lg = ctx.createGain();
          lg.gain.value = vib;
          osc("sine", 4.8 + v * 0.3, t, dur + release + 0.1).connect(lg).connect(o.detune);
        }
        o.connect(lp);
      }
    });
    lp.connect(a);
    send(a, io, fx);
  },
  shimmer(io, t, notes, dur, opts) {
    const attack = opts.attack || 1;
    this.padChord(io, t, notes, dur, { wave: "triangle", voices: 2, spread: 7, cut: 2200, ...opts });
    this.padChord(io, t, notes.map((n) => n + 12), dur, { wave: "sine", voices: 1, attack: attack * 1.3, g: opts.g * 0.7, cut: 6000, fx: opts.fx });
  },
  drone(io, t, notes, dur, opts) {
    this.padChord(io, t, [notes[0] - 12, notes[0] - 5], dur, { wave: "sine", voices: 2, spread: 5, cut: 600, ...opts });
    this.padChord(io, t, notes.map((n) => n + 12), dur, { wave: "sine", voices: 1, g: opts.g * 0.5, cut: 5000, vib: 3, attack: opts.attack, fx: opts.fx });
  },
  // bass
  sub(io, t, f, { g = 0.2, dur = 0.3 } = {}) {
    const a = gainEnv(t, g, 0.01, dur * 0.7, dur * 0.3);
    osc("sine", f, t, dur + 0.05).connect(a);
    send(a, io);
  },
  tri(io, t, f, { g = 0.2, dur = 0.12 } = {}) {
    const a = gainEnv(t, g, 0.003, dur * 0.6, dur * 0.4);
    osc("triangle", f, t, dur + 0.04).connect(a);
    send(a, io);
  },
  pulseBass(io, t, f, { g = 0.12, dur = 0.14 } = {}) {
    const lp = filt("lowpass", 700, 4);
    sweep(lp, t, 700, 220, dur);
    const a = gainEnv(t, g, 0.004, dur * 0.5, dur * 0.5);
    osc("sawtooth", f, t, dur + 0.05).connect(lp).connect(a);
    send(a, io);
  },
  acid(io, t, f, { g = 0.1, dur = 0.14, accent = false } = {}) {
    const lp = filt("lowpass", 350, 13);
    sweep(lp, t, accent ? 3200 : 1700, 260, dur * 1.3);
    const a = gainEnv(t, accent ? g * 1.35 : g, 0.003, dur * 0.7, dur * 0.3);
    osc("sawtooth", f, t, dur + 0.06).connect(lp).connect(a);
    send(a, io);
  },
  e808(io, t, f, { g = 0.3, dur = 0.8 } = {}) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * 2.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    o.start(t);
    o.stop(t + dur + 0.05);
    const a = gainEnv(t, g, 0.004, dur * 0.35, dur * 0.65);
    const sat = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i - 128) / 128) * 2.2);
    sat.curve = curve;
    o.connect(sat).connect(a);
    send(a, io);
  },
  reese(io, t, f, { g = 0.13, dur = 0.7 } = {}) {
    const lp = filt("lowpass", 520, 2);
    lp.frequency.setValueAtTime(520, t);
    lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(380, t + dur);
    const a = gainEnv(t, g, 0.01, dur * 0.8, dur * 0.2);
    [-14, 14].forEach((d) => {
      const o = osc("sawtooth", f, t, dur + 0.05);
      o.detune.value = d;
      o.connect(lp);
    });
    lp.connect(a);
    send(a, io);
  },
  slap(io, t, f, { g = 0.2, dur = 0.16 } = {}) {
    this.pluck(io, t, f, { wave: "sawtooth", g, decay: dur, cut: 500, bright: 5 });
    this.pluck(io, t, f * 2, { wave: "square", g: g * 0.25, decay: 0.05, cut: 2200, bright: 2 });
  },
};

const D = {
  kick(io, t, { g = 0.5, from = 150, to = 44, decay = 0.28 } = {}) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay * 0.45);
    o.start(t);
    o.stop(t + decay + 0.05);
    const a = decayEnv(t, g, decay);
    o.connect(a);
    send(a, io);
  },
  snare(io, t, { g = 0.2, decay = 0.17, tone = 190 } = {}) {
    const a = decayEnv(t, g, decay);
    noiseSource(t, decay + 0.05).connect(filt("highpass", 1700)).connect(a);
    const b = decayEnv(t, g * 0.55, decay * 0.6);
    osc("triangle", tone, t, decay).connect(b);
    send(a, io, { verb: 1 });
    send(b, io);
  },
  clap(io, t, { g = 0.2 } = {}) {
    [0, 0.011, 0.023].forEach((d, i) => {
      const a = decayEnv(t + d, g * (i === 2 ? 1 : 0.7), i === 2 ? 0.18 : 0.02);
      noiseSource(t + d, 0.2).connect(filt("bandpass", 1300, 1.3)).connect(a);
      send(a, io, { verb: 1 });
    });
  },
  hat(io, t, { g = 0.06, open = false, hp = 7500 } = {}) {
    const dec = open ? 0.22 : 0.04;
    const a = decayEnv(t, g, dec);
    noiseSource(t, dec + 0.03).connect(filt("highpass", hp)).connect(a);
    send(a, io);
  },
  rim(io, t, { g = 0.1 } = {}) {
    const a = decayEnv(t, g, 0.03);
    osc("square", 820, t, 0.04).connect(a);
    send(a, io);
  },
  shaker(io, t, { g = 0.035 } = {}) {
    const a = gainEnv(t, g, 0.012, 0.01, 0.05);
    noiseSource(t, 0.08).connect(filt("bandpass", 6500, 0.9)).connect(a);
    send(a, io);
  },
  brush(io, t, { g = 0.05 } = {}) {
    const a = gainEnv(t, g, 0.1, 0.05, 0.15);
    noiseSource(t, 0.3).connect(filt("bandpass", 3200, 0.7)).connect(a);
    send(a, io, { verb: 1 });
  },
  timp(io, t, { g = 0.4, f = 70 } = {}) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
    o.start(t);
    o.stop(t + 1.5);
    const a = decayEnv(t, g, 1.3);
    o.connect(a);
    send(a, io, { verb: 1 });
    const b = decayEnv(t, g * 0.4, 0.06);
    noiseSource(t, 0.08).connect(filt("lowpass", 900)).connect(b);
    send(b, io, { verb: 1 });
  },
  cym(io, t, { g = 0.05 } = {}) {
    const a = gainEnv(t, g, 0.4, 0.2, 1.7);
    noiseSource(t, 2.4).connect(filt("highpass", 5000)).connect(a);
    send(a, io, { verb: 1 });
  },
};

// A little vinyl dust for the lofi style, and rain for the night ones.
const crackle = (io, t, span) => {
  for (let i = 0; i < 3; i++) {
    if (Math.random() > 0.45) continue;
    const at = t + Math.random() * span;
    const a = decayEnv(at, 0.03 + Math.random() * 0.03, 0.006);
    noiseSource(at, 0.01).connect(filt("highpass", 2500)).connect(a);
    send(a, io);
  }
};
const rain = (io, t, dur, amount) => {
  const a = gainEnv(t, 0.02 * amount, 1, dur - 1, 1);
  noiseSource(t, dur + 1).connect(filt("bandpass", 4200, 0.5)).connect(a);
  send(a, io, { verb: 1 });
};

// --- sequencer -------------------------------------------------------------

const at = (pat, pos) => (pat ? pat[pos % pat.length] : ".");

function scheduleStep(th, io, t0, step, stepDur) {
  const S = th.spec;
  const spb = th.spb;
  const bars = th.chords.length;
  const bar = Math.floor(step / spb) % bars;
  const pos = step % spb;
  const t = t0 + (pos % 2 ? (S.swing || 0) * stepDur : 0);
  const chord = th.chords[bar];
  const barDur = stepDur * spb;
  const fx = { echo: S.fx?.echo, verb: S.fx?.verb };

  if (pos === 0) {
    if (S.pad) {
      const p = { ...S.pad, fx };
      if (S.pad.inst === "strings") V.padChord(io, t, chord, barDur, { wave: "sawtooth", voices: 3, spread: 14, vib: 6, release: 1.2, ...p });
      else if (S.pad.inst === "super") V.padChord(io, t, chord, barDur, { wave: "sawtooth", voices: 4, spread: 16, ...p });
      else if (S.pad.inst === "shimmer") V.shimmer(io, t, chord, barDur, p);
      else if (S.pad.inst === "drone") V.drone(io, t, chord, barDur, p);
      else V.padChord(io, t, chord, barDur, { wave: "triangle", voices: 2, spread: 6, cut: 1100, ...p });
    }
    if (S.fx?.rain) rain(io, t, barDur, S.fx.rain);
    if (S.drums?.crackle) crackle(io, t, barDur);
  }

  if (S.comp && at(S.comp.pat, pos) !== ".") {
    const inst = S.comp.inst;
    if (inst === "roll") chord.forEach((n, i) => V.piano(io, t + i * 0.09, midi(n), { g: S.comp.g, fx }));
    else chord.forEach((n) => V[inst](io, t, midi(n), { g: S.comp.g, fx }));
  }

  if (S.bass) {
    const c = at(S.bass.pat, pos);
    if (c !== ".") {
      const inst = S.bass.inst;
      let n = th.bass[bar];
      if (inst === "walk") n += [0, chord[1] - chord[0], chord[2] - chord[0], chord[1] - chord[0]][Math.floor(pos / 4) % 4];
      const f = midi(n);
      const g = S.bass.g;
      if (inst === "acid") V.acid(io, t, f, { g, dur: stepDur * 0.9, accent: c === "X" || pos % 4 === 0 });
      else if (inst === "pulse") V.pulseBass(io, t, f, { g, dur: stepDur * 0.85 });
      else if (inst === "tri") V.tri(io, t, f, { g, dur: stepDur * 0.85 });
      else if (inst === "slap") V.slap(io, t, f, { g, dur: stepDur * 1.4 });
      else if (inst === "e808") V.e808(io, t, f, { g, dur: stepDur * 8 });
      else if (inst === "reese") V.reese(io, t, f, { g, dur: stepDur * 6 });
      else V.sub(io, t, f, { g, dur: stepDur * (inst === "walk" ? 3.4 : 3) });
    }
  }

  if (S.lead) {
    const n = th.lead[step % (spb * bars)];
    if (n) {
      const L = S.lead;
      const o = { g: L.g, fx };
      if (L.inst === "saw" || L.inst === "pulse") V[L.inst](io, t, midi(n), { ...o, dur: stepDur * 0.9 });
      else if (L.inst === "flute") V.flute(io, t, midi(n), { ...o, dur: stepDur * 4 });
      else V[L.inst](io, t, midi(n), o);
    }
  }

  const dr = S.drums;
  if (dr) {
    if (at(dr.kick, pos) !== ".") {
      if (S.bass?.inst === "e808") D.kick(io, t, { g: 0.32, from: 120, to: 50, decay: 0.2 });
      else D.kick(io, t, { g: 0.5 });
    }
    const sn = at(dr.snare, pos);
    if (sn !== ".") D.snare(io, t, { g: sn === "g" ? 0.07 : 0.2 });
    if (at(dr.clap, pos) !== ".") D.clap(io, t, { g: 0.18 });
    const h = at(dr.hat, pos);
    if (h === "x" || h === "X") D.hat(io, t, { g: h === "X" ? 0.09 : 0.055 });
    if (h === "o") D.hat(io, t, { g: 0.07, open: true });
    if (h === "r") {
      D.hat(io, t, { g: 0.05 });
      D.hat(io, t + stepDur * 0.5, { g: 0.04 });
    }
    if (at(dr.rim, pos) !== ".") D.rim(io, t, { g: 0.09 });
    if (at(dr.shaker, pos) !== ".") D.shaker(io, t, { g: pos % 2 ? 0.025 : 0.04 });
    if (at(dr.brush, pos) !== ".") D.brush(io, t);
    if (at(dr.timp, pos) !== ".") D.timp(io, t, { f: midi(th.bass[bar] - 12) });
    if (at(dr.cym, pos) !== ".") D.cym(io, t);
    if (dr.glitch && Math.random() < 0.18) {
      // stutter: a burst of tiny hats
      for (let i = 0; i < 4; i++) D.hat(io, t + (i * stepDur) / 4, { g: 0.04 * (1 - i * 0.15), hp: 9000 });
    }
  }
}

// One loop = a dry bus plus an echo (dotted-eighth feedback delay) and a
// reverb (generated noise impulse), mixed by each style's fx settings.
function makeBuses(theme, dest) {
  const S = theme.spec;
  const bus = ctx.createGain();
  bus.gain.value = 0;
  bus.connect(dest);
  const echoIn = ctx.createGain();
  echoIn.gain.value = S.fx?.echo ?? 0;
  const delay = ctx.createDelay(2);
  delay.delayTime.value = Math.min(1.9, (60 / theme.bpm / 4) * 3);
  const fb = ctx.createGain();
  fb.gain.value = 0.38;
  const echoLp = filt("lowpass", 3200);
  echoIn.connect(delay).connect(echoLp);
  echoLp.connect(fb).connect(delay);
  echoLp.connect(bus);
  const verbIn = ctx.createGain();
  verbIn.gain.value = S.fx?.verb ?? 0;
  const verb = ctx.createConvolver();
  if (!irBuffer || irBuffer.sampleRate !== ctx.sampleRate) {
    const len = Math.floor(ctx.sampleRate * 2.2);
    irBuffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = irBuffer.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
  }
  verb.buffer = irBuffer;
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.9;
  verbIn.connect(verb).connect(verbOut).connect(bus);
  return { bus, echoIn, verbIn };
}

function startLoop(theme) {
  const io = makeBuses(theme, master);
  const stepDur = 60 / theme.bpm / 4;
  const steps = theme.spb * theme.chords.length;
  let step = 0;
  let nextTime = ctx.currentTime + 0.05;
  // Look-ahead scheduler: every 60ms, book everything due in the next 180ms.
  const timer = setInterval(() => {
    // If the page stalled (a busy main thread, a backgrounded tab), skip the
    // missed steps rather than playing them all back-to-back in a burst.
    if (nextTime < ctx.currentTime - 0.1) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.18) {
      scheduleStep(theme, io, nextTime, step, stepDur);
      nextTime += stepDur;
      step = (step + 1) % steps;
    }
  }, 60);
  io.bus.gain.linearRampToValueAtTime(theme.spec.level ?? 1, ctx.currentTime + 0.5);
  return () => {
    clearInterval(timer);
    const t = ctx.currentTime;
    io.bus.gain.cancelScheduledValues(t);
    io.bus.gain.setValueAtTime(io.bus.gain.value, t);
    io.bus.gain.linearRampToValueAtTime(0, t + 0.4);
    setTimeout(() => io.bus.disconnect(), 800);
  };
}

/**
 * Analysis helper (tree-shaken out of the site build): renders `seconds` of a
 * reel's loop offline, with no speakers and faster than real time, and returns
 * the mono samples. The live engine is untouched.
 */
export async function renderPreview(music, seconds = 8, sampleRate = 22050) {
  const theme = themeFor(music);
  const live = { ctx, master, noiseBuffer, irBuffer };
  const off = new OfflineAudioContext(1, Math.floor(seconds * sampleRate), sampleRate);
  ctx = off;
  master = off.createGain();
  master.gain.value = 0.9;
  master.connect(off.destination);
  noiseBuffer = null;
  irBuffer = null;
  try {
    const io = makeBuses(theme, master);
    io.bus.gain.value = theme.spec.level ?? 1;
    const stepDur = 60 / theme.bpm / 4;
    const steps = theme.spb * theme.chords.length;
    for (let i = 0, t = 0; t < seconds; i++, t += stepDur) scheduleStep(theme, io, t, i % steps, stepDur);
    return (await off.startRendering()).getChannelData(0);
  } finally {
    ({ ctx, master, noiseBuffer, irBuffer } = live);
  }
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
    if (ctx.state !== "running" && !muted) ctx.resume().catch(() => {});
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
  if (c.state !== "running") {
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
    if (c.state !== "running") await c.resume().catch(() => {});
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
