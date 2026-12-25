// "settled" on <html>: the page on screen is laid out in full. Until then the
// homepage skips its sections far below the fold (App.css), which is most of
// the work of showing it. index.html does this for the page that was opened.

/** Runs `fn` once the browser has painted what is on screen now. */
export const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn));

const settle = () => document.documentElement.classList.add("settled");

/** Lay out the rest when the browser has nothing better to do. */
export const settleWhenIdle = () => {
  if (window.requestIdleCallback) window.requestIdleCallback(settle, { timeout: 1500 });
  else setTimeout(settle, 500);
};

/** For a page about to be shown from its top. Any input ends it, as links to a #section need the real heights. */
export const skipFarSections = () => {
  document.documentElement.classList.remove("settled");
  ["pointerdown", "keydown"].forEach((type) =>
    window.addEventListener(type, settle, { capture: true, passive: true, once: true })
  );
  afterPaint(settleWhenIdle);
};
