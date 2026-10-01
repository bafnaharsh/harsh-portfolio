// Render worker for the ASCII portrait (see AsciiPortrait.jsx).
//
// The page transfers its <canvas> here as an OffscreenCanvas; this worker owns
// the particle simulation and every glyph draw, so the fly-in costs the main
// thread nothing but a handful of postMessage calls. Messages from the page:
//   {t: "data",  size, b64}     packed particles for one size (decoded once)
//   {t: "init",  canvas}        the transferred OffscreenCanvas
//   {t: "size",  size, dpr}     (re)start at this size: fresh particles, blank
//   {t: "start", size}          begin the fly-in (page has painted, fonts in)
//   {t: "ptr", x, y} / {t: "leave"}   pointer scatter, canvas-local CSS px
//   {t: "screen", on} / {t: "vis", on}  intersection / page visibility
//   {t: "pause"}                the component unmounted
// The worker answers {t: "fail"} if it cannot get a 2D context, and the page
// falls back to drawing on the main thread.

import { decodeAsciiBlob } from "./asciiData.js";
import { createParticles, createPortraitLoop } from "./asciiSim.js";

const decoded = {};
let loop = null;
let size = 0;
let dpr = 1;
let awaitingData = false;

// Workers that can drive an OffscreenCanvas have requestAnimationFrame; the
// timer is only a safety net.
const raf = self.requestAnimationFrame
  ? (cb) => self.requestAnimationFrame(cb)
  : (cb) => setTimeout(cb, 1000 / 60);
const caf = self.cancelAnimationFrame
  ? (id) => self.cancelAnimationFrame(id)
  : (id) => clearTimeout(id);

const resetForSize = () => {
  if (!loop || !size) return;
  loop.setSize(size, dpr);
  loop.setVisible(true);
  loop.setOnScreen(true);
  if (decoded[size]) {
    loop.setParticles(createParticles(decoded[size]));
    awaitingData = false;
  } else {
    awaitingData = true;
  }
};

self.onmessage = (e) => {
  const m = e.data;
  switch (m.t) {
    case "data":
      if (!decoded[m.size]) decoded[m.size] = decodeAsciiBlob(m.b64);
      if (awaitingData && loop && m.size === size) {
        awaitingData = false;
        loop.setParticles(createParticles(decoded[size]));
      }
      break;
    case "init":
      if (loop) loop.stop();
      loop = createPortraitLoop({ canvas: m.canvas, raf, caf });
      if (!loop) {
        self.postMessage({ t: "fail" });
        return;
      }
      break;
    case "size":
      size = m.size;
      dpr = m.dpr;
      resetForSize();
      break;
    case "start":
      if (loop && m.size === size && !awaitingData) loop.startClock();
      break;
    case "ptr":
      if (loop) loop.pointer(m.x, m.y);
      break;
    case "leave":
      if (loop) loop.leave();
      break;
    case "screen":
      if (loop) loop.setOnScreen(m.on);
      break;
    case "vis":
      if (loop) loop.setVisible(m.on);
      break;
    case "pause":
      if (loop) loop.stop();
      break;
    default:
      break;
  }
};
