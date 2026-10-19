// Cursor-following glow for buttons and links (idea: buttons.cool/button/RNPNMzg).
// One delegated listener writes the pointer position into --mx/--my on whichever
// glow target is under the cursor; src/styles/Glow.css paints a radial gradient
// at that point. Keep GLOW_SELECTOR and the selector list in Glow.css in sync.
export const GLOW_SELECTOR = [
  ".intro-contact",
  ".joblist-cert-button",
  ".explore-link",
  ".back-button",
  ".cert-back-link",
  ".notfound-link",
  ".error-boundary-btn",
  ".projects-carousel-btn",
  ".reels-pill",
  ".view-toggle-group",
  ".navbar .nav-link",
  ".navbar-brand",
  ".pdf-viewer-share-btn",
  ".back-to-top",
].join(",");

export function installGlow() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  // Touch screens have no hover; the glow would just stick after a tap.
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return () => {};

  // Written synchronously, in the same event that starts the hover: deferring
  // to a frame lets the first frame of a new link paint with a stale position.
  const onMove = (event) => {
    const el = event.target.closest?.(GLOW_SELECTOR);
    if (!el) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - box.left}px`);
    el.style.setProperty("--my", `${event.clientY - box.top}px`);
  };
  document.addEventListener("pointerover", onMove, { passive: true });
  document.addEventListener("pointermove", onMove, { passive: true });
  return () => {
    document.removeEventListener("pointerover", onMove);
    document.removeEventListener("pointermove", onMove);
  };
}
