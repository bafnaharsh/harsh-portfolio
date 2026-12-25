// Bootstrap's reboot sets `:root { scroll-behavior: smooth }`. Under that rule
// both window.scrollTo(x, y) and scrollTo({ behavior: "auto" }) animate, so any
// code that must land somewhere *now* (a rAF-driven ease, restoring the
// position after the mobile menu un-pins <body>, a route change) overrides it,
// but only for the duration of the call. The previous inline value is put back
// synchronously, so native smooth scrolling of in-page anchor links keeps
// working afterwards. Only the root element matters: <body>'s
// scroll-behavior does not apply to the viewport scroller.
export function withInstantScroll(fn) {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  // Flush the style change. Chromium skips the style/layout update for
  // window.scrollTo(0, 0) (a scroll to the origin can never be clamped), so
  // without this it would still see the stale `smooth` and animate.
  void getComputedStyle(root).scrollBehavior;
  try {
    fn();
  } finally {
    root.style.scrollBehavior = previous;
  }
}

export const scrollToInstantly = (top) =>
  withInstantScroll(() => window.scrollTo(0, top));

/** How far down the page is, also while the open menu pins it (NavBar.jsx). */
export const pageScrollY = () => -parseInt(document.body.style.top) || window.scrollY;
