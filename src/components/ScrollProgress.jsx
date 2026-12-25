import React, { useEffect, useRef } from "react";
import "../styles/ScrollProgress.css";

// Thin bar pinned to the very top of the viewport that fills left-to-right as
// the visitor scrolls through the page.
//
// Where the browser has scroll-driven animations, ScrollProgress.css does all
// of it on the compositor and no JavaScript runs while scrolling. Elsewhere
// (and under reduced motion, where index.css switches animations off) the bar
// is moved here, straight on the element: no component re-renders per frame.
const cssDrivesIt = () =>
  window.CSS?.supports?.("animation-timeline: scroll()") &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ScrollProgress = () => {
  const barRef = useRef(null);

  useEffect(() => {
    if (cssDrivesIt()) return undefined;
    let frame = 0;
    // Scrollable distance, cached: reading scrollHeight on every scroll would
    // force a layout. Re-measured only when the page's size can have changed.
    let docHeight = -1;

    const update = () => {
      frame = 0;
      if (docHeight < 0) docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onResize = () => {
      docHeight = -1;
      onScroll();
    };

    // Fires once on observe() as well, which covers the first measurement.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
    observer?.observe(document.body);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div className="scroll-progress" aria-hidden="true">
      <div className="scroll-progress-bar" ref={barRef} />
    </div>
  );
};

export default ScrollProgress;