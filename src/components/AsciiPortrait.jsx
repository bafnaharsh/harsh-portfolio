import React, { useRef, useEffect, useState } from "react";
import { useClientStore } from "../hooks/useClientStore";
// Inlined into the bundle: as a separate file it was only requested after the
// app had booted, one more full round trip before the portrait could start.
import PortraitWorker from "../assets/asciiPortrait.worker.js?worker&inline";
import { decodeAsciiBlob } from "../assets/asciiData";
import {
  createParticles,
  createPortraitLoop,
  paintStatic,
  PORTRAIT_ZOOM,
  setupCanvas,
} from "../assets/asciiSim";

// Canvas size by viewport width. Only these three sizes exist in the
// pre-computed particle data (src/assets/asciiBlob<size>.js). The same
// breakpoints are repeated as media queries on the <link rel="modulepreload">
// tags that vite.config.js (asciiPreload) adds to index.html.
const calculateSize = (width) => {
  if (width <= 480) return 220;
  if (width <= 991) return 280;
  return 400;
};

// One lazily-loaded module per size, so a phone downloads 2.5 kB gzip of
// particles instead of all three sizes' 11 kB. index.html already preloads the
// module for the current viewport, so this import resolves from the preload
// instead of starting a request after the app has booted.
const BLOB_LOADERS = {
  220: () => import("../assets/asciiBlob220.js"),
  280: () => import("../assets/asciiBlob280.js"),
  400: () => import("../assets/asciiBlob400.js"),
};
const blobPromises = {};
const loadBlob = (size) => {
  if (!blobPromises[size]) blobPromises[size] = BLOB_LOADERS[size]().then((m) => m.default);
  return blobPromises[size];
};

// Decoded once per size and kept for remounts / resizes (main-thread paths).
const decodedCache = {};
const loadDecoded = (size) =>
  loadBlob(size).then((b64) => {
    if (!decodedCache[size]) decodedCache[size] = decodeAsciiBlob(b64);
    return decodedCache[size];
  });

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const getReduceMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia(REDUCE_QUERY).matches;

// Viewport-dependent state read through useClientStore, whose server
// snapshot is what the build-time pre-render (and the first render) use:
// no size (Intro.css sizes the canvas by the same breakpoints until React
// knows it) and motion allowed. React re-renders with the real values right
// after hydrating, so the markup never mismatches.
const subscribeResize = (onChange) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
const getSize = () => calculateSize(window.innerWidth);
const getSizeServer = () => null;

const subscribeReduceMotion = (onChange) => {
  if (typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};
const getReduceMotionServer = () => false;

// Resolves once the web fonts have settled (or after a short timeout), so the
// fly-in starts after the font-swap relayouts rather than being interrupted by
// them. On repeat visits the fonts are cached and this resolves immediately.
const whenFontsSettled = () => {
  if (typeof document === "undefined" || !document.fonts?.ready) return Promise.resolve();
  return Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1200)),
  ]);
};

// The fly-in starts in the first idle period after that (bounded at 500 ms),
// so it does not stack on the React mount and the first paints of the page.
const whenIdle = (fn) => {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(fn, { timeout: 500 });
  } else {
    setTimeout(fn, 50);
  }
};

// ---------------------------------------------------------------------------
// Off-main-thread rendering. Where the browser can hand a canvas to a worker
// (transferControlToOffscreen), the whole simulation and its ~2600 fillText
// calls per frame run in src/assets/asciiPortrait.worker.js; the page only
// forwards pointer, visibility and size changes. Otherwise - or if the worker
// fails to start - the same loop (src/assets/asciiSim.js) runs here.
// ---------------------------------------------------------------------------
const canUseWorker = () =>
  typeof Worker !== "undefined" &&
  typeof HTMLCanvasElement !== "undefined" &&
  typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function";

let worker = null;
let workerFailed = false;
const workerFailListeners = new Set();
const postedSizes = new Set();
// A canvas element can be transferred only once; StrictMode re-runs effects.
const transferredCanvases = new WeakSet();

const failWorker = () => {
  if (workerFailed) return;
  workerFailed = true;
  if (worker) {
    try {
      worker.terminate();
    } catch {
      /* already gone */
    }
  }
  worker = null;
  workerFailListeners.forEach((fn) => fn());
};

const getWorker = () => {
  if (worker || workerFailed) return worker;
  try {
    worker = new PortraitWorker();
  } catch {
    failWorker();
    return null;
  }
  worker.addEventListener("error", failWorker);
  worker.addEventListener("message", (e) => {
    if (e.data && e.data.t === "fail") failWorker();
  });
  return worker;
};

// Hands the worker one size's packed particles (it decodes them itself).
const sendBlob = (size) =>
  loadBlob(size).then((b64) => {
    if (worker && !postedSizes.has(size)) {
      worker.postMessage({ t: "data", size, b64 });
      postedSizes.add(size);
    }
  });

// Start fetching the particle module, and spinning up the worker, as soon as
// this module is evaluated rather than when React mounts the canvas - but only
// on the page that has a portrait: this module is in the bundle of every page.
const opensOnPortrait = () =>
  window.location.pathname === "/" && new URLSearchParams(window.location.search).get("view") !== "agent";

if (typeof window !== "undefined" && opensOnPortrait()) {
  const initialSize = calculateSize(window.innerWidth);
  loadBlob(initialSize).catch(() => {});
  if (!getReduceMotion() && canUseWorker() && getWorker()) {
    sendBlob(initialSize).catch(() => {});
  }
}

const AsciiPortrait = () => {
  const canvasRef = useRef(null);
  // null only on the server and during hydration (see getSizeServer).
  const size = useClientStore(subscribeResize, getSize, getSizeServer);
  // Under prefers-reduced-motion there is no fly-in and no pointer scatter: the
  // settled portrait is painted once and nothing loops.
  const reduceMotion = useClientStore(subscribeReduceMotion, getReduceMotion, getReduceMotionServer);
  // Only used as the canvas key (never serialised into the markup).
  const [workerOk, setWorkerOk] = useState(() => !workerFailed && canUseWorker());
  const mode = reduceMotion ? "static" : workerOk ? "worker" : "main";

  useEffect(() => {
    const onFail = () => setWorkerOk(false);
    workerFailListeners.add(onFail);
    if (workerFailed) onFail();
    return () => workerFailListeners.delete(onFail);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size) return;

    let cancelled = false;
    const dpr = window.devicePixelRatio || 1;

    if (mode === "static") {
      // Paint every glyph at its resting place and alpha, once the data is in.
      const ctx = canvas.getContext("2d");
      setupCanvas(canvas, ctx, size, dpr);
      loadDecoded(size).then((data) => {
        if (!cancelled) paintStatic(ctx, size, createParticles(data));
      });
      return () => {
        cancelled = true;
      };
    }

    // `target` is the running portrait: the worker behind a message channel,
    // or the shared loop driven on this thread.
    let target;
    let startWhenReady;
    if (mode === "worker") {
      const w = getWorker();
      // null only once the worker has failed; the fail listener above has
      // already switched this component to the main-thread path.
      if (!w) return;
      try {
        if (!transferredCanvases.has(canvas)) {
          const offscreen = canvas.transferControlToOffscreen();
          transferredCanvases.add(canvas);
          w.postMessage({ t: "init", canvas: offscreen }, [offscreen]);
        }
      } catch {
        failWorker();
        return;
      }
      w.postMessage({ t: "size", size, dpr });
      const post = (m) => {
        if (worker) worker.postMessage(m);
      };
      target = {
        pointer: (x, y) => post({ t: "ptr", x, y }),
        leave: () => post({ t: "leave" }),
        setOnScreen: (on) => post({ t: "screen", on }),
        setVisible: (on) => post({ t: "vis", on }),
        stop: () => post({ t: "pause" }),
      };
      startWhenReady = () =>
        sendBlob(size).then(() => {
          // No waiting for fonts or idle time here: the worker draws with a
          // system font on its own thread, so page work cannot interrupt it.
          if (!cancelled) post({ t: "start", size });
        });
    } else {
      const loop = createPortraitLoop({
        canvas,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      });
      loop.setSize(size, dpr);
      target = loop;
      startWhenReady = () =>
        loadDecoded(size).then((data) => {
          if (cancelled) return;
          loop.setParticles(createParticles(data));
          whenFontsSettled().then(() => {
            if (cancelled) return;
            whenIdle(() => {
              if (!cancelled) loop.startClock();
            });
          });
        });
    }

    const handleMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      target.pointer((e.clientX - rect.left) / PORTRAIT_ZOOM, (e.clientY - rect.top) / PORTRAIT_ZOOM);
    };

    // Passive and never cancelled: a finger dragged over the portrait still
    // scatters it, but the page keeps scrolling (touch-action: pan-y below).
    const handleTouchMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const touch = e.touches[0];
      target.pointer((touch.clientX - rect.left) / PORTRAIT_ZOOM, (touch.clientY - rect.top) / PORTRAIT_ZOOM);
    };

    const handleLeave = () => target.leave();

    // Hidden tab: stop the loop outright (a worker's frames are not tied to
    // the page's rAF throttling), resume where it left off on return.
    const handleVisibility = () => target.setVisible(!document.hidden);

    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseleave", handleLeave);
    canvas.addEventListener("touchmove", handleTouchMove, { passive: true });
    canvas.addEventListener("touchend", handleLeave);
    document.addEventListener("visibilitychange", handleVisibility);
    if (document.hidden) target.setVisible(false);

    // Scrolled out of the hero: nothing to show, so nothing to compute.
    let observer = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        target.setOnScreen(entries[entries.length - 1].isIntersecting);
      });
      observer.observe(canvas);
    }

    startWhenReady().catch(() => {});

    return () => {
      cancelled = true;
      target.stop();
      if (observer) observer.disconnect();
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseleave", handleLeave);
      canvas.removeEventListener("touchmove", handleTouchMove);
      canvas.removeEventListener("touchend", handleLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [size, mode]);

  return (
    <canvas
      // A canvas handed to the worker can never be drawn on here again, so
      // switching between worker / main-thread / static paths remounts it.
      key={mode}
      ref={canvasRef}
      role="img"
      aria-label="Animated ASCII portrait"
      className="simulation-container"
      style={{
        ...(size ? { width: `${size * PORTRAIT_ZOOM}px`, height: `${size * PORTRAIT_ZOOM}px` } : null),
        cursor: reduceMotion ? "default" : "crosshair",
        touchAction: "pan-y pinch-zoom",
      }}
    />
  );
};

export default AsciiPortrait;
