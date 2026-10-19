// ASCII portrait simulation + canvas painter.
//
// Shared by the two places the portrait can run:
//   - src/assets/asciiPortrait.worker.js, on an OffscreenCanvas inside a
//     worker (the default wherever canvas.transferControlToOffscreen exists),
//     so the fly-in's ~2600 glyph draws per frame never touch the main thread;
//   - AsciiPortrait.jsx itself, on the page's canvas, as the fallback.
// Both drive it through createPortraitLoop(), so they paint the same pixels.
// No DOM access here: only the 2D context API, which an OffscreenCanvas has too.

import { ASCII_CHARS } from "./asciiData.js";

const CHARS = ASCII_CHARS.split("");

// The fly-in's active window: past this every particle's `isActive` is false,
// so the image can no longer change on its own.
const FLYIN_SECONDS = 3.0;
// A frame gap of two or more frames means something else owns the thread; only
// then is it worth repainting every other frame (at 20ms the toggle itself read
// as a stutter on otherwise smooth machines).
const SLOW_FRAME_MS = 34;
// A gap longer than this is a stall (font-swap relayout, chunk parse, GC), not
// a slow frame. The easing is clock-driven, so instead of letting the particles
// jump ahead when frames resume, the clock is paused for the stalled time.
const HITCH_MS = 40;
const FRAME_MS = 1000 / 60;

// Every particle has its own alpha. Alpha is rounded to one of ALPHA_LEVELS
// steps and particles are batched per step, so a frame makes at most 63
// fillStyle assignments from a pre-built table instead of building an
// "rgba(...)" string per particle. A 1/63 alpha step is far below the
// perceptual threshold for a 5-7px glyph, and because every glyph shares the
// same RGB, source-over compositing of the batches is order-independent.
//
// (A pre-rendered glyph atlas + drawImage was measured as an alternative: in
// Chromium it was no faster than fillText - 13-25 ms vs 10-19 ms per 2665-glyph
// frame at 4x CPU throttling - and it resamples glyphs at fractional offsets,
// so it was not adopted. Moving the loop off the main thread is what pays.)
const ALPHA_LEVELS = 64;
const LEVEL_STYLES = Array.from(
  { length: ALPHA_LEVELS },
  (_, level) => `rgba(100, 255, 218, ${level / (ALPHA_LEVELS - 1)})`
);

const levelOf = (a) =>
  a >= 1 ? ALPHA_LEVELS - 1 : a > 0 ? Math.round(a * (ALPHA_LEVELS - 1)) : 0;

// Takes the decoded structure-of-arrays table and builds the mutable particle
// objects the render loop mutates in place. Glyph 0 is the space character: it
// paints nothing, so those entries (~8% of every size) are dropped here instead
// of being simulated and then skipped 60 times a second.
export const createParticles = (data) => {
  const { count, x: xs, y: ys, charIndex, alpha } = data;
  const particles = [];
  for (let i = 0; i < count; i++) {
    const ci = charIndex[i];
    if (ci === 0) continue;
    const x = xs[i];
    const y = ys[i];
    // The shimmer and "breathing" terms are sin/cos of (time * k + constant).
    // Pre-splitting them with the angle-sum identity turns three transcendental
    // calls per particle per frame into three multiply-adds.
    const shimmer = Math.random() * Math.PI * 2;
    const phaseY = y * 0.1;
    const phaseX = x * 0.1;
    particles.push({
      x: x + (Math.random() - 0.5) * 400,
      y: y + (Math.random() - 0.5) * 400,
      targetX: x,
      targetY: y,
      vx: 0,
      vy: 0,
      char: CHARS[ci],
      baseAlpha: alpha[i],
      delay: Math.random() * 0.4,
      shCos: Math.cos(shimmer),
      shSin: Math.sin(shimmer),
      byCos: Math.cos(phaseY),
      bySin: Math.sin(phaseY),
      bxCos: Math.cos(phaseX),
      bxSin: Math.sin(phaseX),
    });
  }
  return particles;
};

// The simulation runs in `size` x `size` units; the canvas shows it PORTRAIT_ZOOM
// times larger (glyphs included), so the portrait covers more of the hero. The
// CSS sizes in Intro.css and the pointer mapping in AsciiPortrait.jsx follow it.
export const PORTRAIT_ZOOM = 1.2;

// Sizes the backing store for the zoomed `size` at `dpr` and sets up the glyph font.
export const setupCanvas = (canvas, ctx, size, dpr) => {
  const scale = dpr * PORTRAIT_ZOOM;
  canvas.width = Math.round(size * scale);
  canvas.height = Math.round(size * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const fontSize = size <= 280 ? 5 : 7;
  ctx.font = `${fontSize}px monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
};

// Reduced-motion mode: every glyph at its resting place and alpha, once.
export const paintStatic = (ctx, size, particles) => {
  ctx.clearRect(0, 0, size, size);
  for (let level = 1; level < ALPHA_LEVELS; level++) {
    ctx.fillStyle = LEVEL_STYLES[level];
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (levelOf(p.baseAlpha) === level) ctx.fillText(p.char, p.targetX, p.targetY);
    }
  }
};

/**
 * The animated portrait: fly-in, idle shimmer, pointer scatter, and a loop that
 * parks itself once nothing can change the frame.
 *
 * @param {{canvas: HTMLCanvasElement|OffscreenCanvas,
 *          raf: (cb: () => void) => number, caf: (id: number) => void}} opts
 */
export const createPortraitLoop = ({ canvas, raf, caf }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  let size = 0;
  let maxDist = 0;
  let maxDistSq = 0;
  let particles = [];
  let startTime = null;
  const mouse = { x: -1000, y: -1000, active: false };
  const mouseTarget = { x: -1000, y: -1000 };

  // Intrusive singly-linked lists, one head per alpha level, rebuilt each
  // frame without allocating.
  const bucketHead = new Int32Array(ALPHA_LEVELS);
  let bucketNext = new Int32Array(0);

  let rafId = 0;
  let onScreen = true;
  let visible = true;
  let prevFrameAt = 0;
  let paintToggle = false;

  const draw = () => {
    rafId = 0;

    const n = particles.length;
    if (!n || startTime === null) {
      // No data yet, or data present but the fly-in has not been started
      // (waiting for fonts / first paint): stay blank and idle.
      ctx.clearRect(0, 0, size, size);
      prevFrameAt = 0;
      return;
    }

    const now = performance.now();

    const frameGap = prevFrameAt ? now - prevFrameAt : 0;
    prevFrameAt = now;
    // Stall: pause the animation clock for the missing time so the easing
    // resumes where it left off instead of jumping ahead (the visible jitter).
    // Only matters while something is still time-driven (fly-in + settle).
    if (frameGap > HITCH_MS && now - startTime < (FLYIN_SECONDS + 1.5) * 1000) {
      startTime += frameGap - FRAME_MS;
    }
    const elapsed = (now - startTime) / 1000;

    // While the thread is genuinely contended (frames of two or more vsyncs)
    // keep simulating every frame but repaint only every second one. Above
    // FLYIN_SECONDS every particle is past its active window, so the settled
    // frame is never the one that gets skipped.
    let paint = true;
    if (elapsed < FLYIN_SECONDS && frameGap > SLOW_FRAME_MS) {
      paintToggle = !paintToggle;
      paint = paintToggle;
    } else {
      paintToggle = false;
    }

    if (paint) {
      ctx.clearRect(0, 0, size, size);
      if (bucketNext.length < n) bucketNext = new Int32Array(n);
      bucketHead.fill(-1);
    }

    mouse.x += (mouseTarget.x - mouse.x) * 0.15;
    mouse.y += (mouseTarget.y - mouse.y) * 0.15;

    const mouseActive = mouse.active;
    const mx = mouse.x;
    const my = mouse.y;

    // Per-frame halves of the angle-sum expansion (see createParticles).
    const s2 = Math.sin(elapsed * 2);
    const c2 = Math.cos(elapsed * 2);
    const s05 = Math.sin(elapsed * 0.5);
    const c05 = Math.cos(elapsed * 0.5);

    // Stays true only if every particle has reached its target and nothing can
    // change the frame any more, in which case the loop parks itself.
    let resting = !mouseActive;

    for (let i = 0; i < n; i++) {
      const p = particles[i];
      const particleTime = elapsed - p.delay;
      if (particleTime < 0) {
        resting = false;
        continue;
      }

      let easedFade = 1;
      let easedMove = 1;
      if (particleTime < 2.5) {
        const fadeProgress = particleTime < 1.5 ? particleTime / 1.5 : 1;
        const invFade = 1 - fadeProgress;
        easedFade = 1 - invFade * invFade;
        const invMove = 1 - particleTime / 2.5;
        easedMove = 1 - invMove * invMove * invMove;
      }

      const isActive = mouseActive || particleTime < FLYIN_SECONDS;
      let alpha = p.baseAlpha * easedFade;
      if (isActive) alpha += (s2 * p.shCos + c2 * p.shSin) * 0.1;

      if (mouseActive) {
        const rx = p.x - mx;
        const ry = p.y - my;
        const distSq = rx * rx + ry * ry;

        if (distSq < maxDistSq && distSq > 0) {
          const dist = Math.sqrt(distSq);
          const force = (1 - dist / maxDist) * 4;
          p.vx += (rx / dist) * force;
          p.vy += (ry / dist) * force;
        }
      }

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;

      const pullStrength = 0.01 + easedMove * 0.08;
      p.vx += dx * pullStrength;
      p.vy += dy * pullStrength;

      if (isActive) {
        p.vx += (s05 * p.byCos + c05 * p.bySin) * 0.15;
        p.vy += (c05 * p.bxCos - s05 * p.bxSin) * 0.15;
        p.vx *= 0.92;
        p.vy *= 0.92;
        resting = false;
      } else {
        // Rapidly settle when inactive
        p.vx *= 0.85;
        p.vy *= 0.85;

        if (particleTime > 4.0 && Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
          p.x = p.targetX;
          p.y = p.targetY;
          p.vx = 0;
          p.vy = 0;
        } else {
          resting = false;
        }
      }

      p.x += p.vx;
      p.y += p.vy;

      if (!paint) continue;
      const level = levelOf(alpha);
      if (level === 0) continue;
      bucketNext[i] = bucketHead[level];
      bucketHead[level] = i;
    }

    // One fillStyle assignment per occupied alpha level instead of one per
    // particle; the fillText calls themselves are unchanged.
    if (paint) {
      for (let level = 1; level < ALPHA_LEVELS; level++) {
        let i = bucketHead[level];
        if (i < 0) continue;
        ctx.fillStyle = LEVEL_STYLES[level];
        while (i >= 0) {
          const p = particles[i];
          ctx.fillText(p.char, p.x, p.y);
          i = bucketNext[i];
        }
      }
    }

    if (resting) {
      // Frozen frame: the image cannot change until the pointer, the tab or
      // the viewport does, so stop burning frames until one of them fires.
      // Finish the smoothed pointer's journey off-canvas first so a later
      // re-entry starts from exactly where an always-on loop would have.
      mouse.x = mouseTarget.x;
      mouse.y = mouseTarget.y;
      return;
    }

    rafId = raf(draw);
  };

  const start = () => {
    if (!rafId && onScreen && visible && particles.length) {
      rafId = raf(draw);
    }
  };

  const stop = () => {
    if (rafId) {
      caf(rafId);
      rafId = 0;
    }
  };

  return {
    // New canvas size: resize the backing store and drop the old particles.
    setSize(nextSize, dpr) {
      stop();
      size = nextSize;
      maxDist = size * 0.2; // Proportional to size
      maxDistSq = maxDist * maxDist;
      particles = [];
      startTime = null;
      prevFrameAt = 0;
      setupCanvas(canvas, ctx, size, dpr);
    },
    // Fresh particles for the current size; blank until startClock().
    setParticles(next) {
      particles = next;
      startTime = null;
      start();
    },
    startClock() {
      startTime = performance.now();
      start();
    },
    pointer(x, y) {
      mouseTarget.x = x;
      mouseTarget.y = y;
      mouse.active = true;
      start();
    },
    leave() {
      mouse.active = false;
      mouseTarget.x = -1000;
      mouseTarget.y = -1000;
      start();
    },
    setOnScreen(on) {
      onScreen = on;
      if (on) start();
      else stop();
    },
    setVisible(on) {
      visible = on;
      if (on) start();
      else stop();
    },
    stop,
  };
};
