import { useLayoutEffect } from "react";

/**
 * Keeps the page behind a dialog still for as long as the dialog is mounted.
 * On <html>: that is what scrolls here, since index.css gives it an overflow.
 */
export function useScrollLock() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const { overflow, scrollbarGutter } = root.style;
    // Keep the room the scrollbar took up, or the page would jump sideways.
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      root.style.scrollbarGutter = scrollbarGutter;
    };
  }, []);
}
