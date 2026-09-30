import React, { useEffect, useState } from "react";
import "../styles/ScrollProgress.css";

// Thin bar pinned to the very top of the viewport that fills left-to-right as
// the visitor scrolls through the page.
const ScrollProgress = () => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    // Scrollable distance, cached: reading scrollHeight on every scroll (and
    // synchronously during mount) forced a layout. It is re-measured only when
    // the page's size can have changed: body resize (ResizeObserver) or window
    // resize. -1 means "not measured yet".
    let docHeight = -1;
    const measure = () => {
      docHeight = document.documentElement.scrollHeight - window.innerHeight;
    };

    const update = () => {
      frame = 0;
      if (docHeight < 0) measure();
      const scrollTop = window.scrollY;
      const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
      // Quantise to 0.25% so a scroll that barely moves does not re-render
      // (React bails out when the value is unchanged). 0.25% of a 1280px bar
      // is ~3px, below what the eye reads as stepping.
      const quantised = Math.round(Math.min(100, Math.max(0, pct)) * 4) / 4;
      setProgress((prev) => (prev === quantised ? prev : quantised));
    };

    // Coalesce scroll events into one rAF-driven state update per frame.
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    // Invalidate the cache and repaint on the next frame.
    const onResize = () => {
      docHeight = -1;
      onScroll();
    };

    // FadeInSection starts blocks at translateY(20px), which adds scrollable
    // overflow without resizing <body>; when the reveal transition ends that
    // overflow disappears, so re-measure then as well (only for that
    // transition: card hovers, the nav and the dots fire transitionend too).
    const onTransitionEnd = (e) => {
      if (e.propertyName === "transform" && e.target.classList?.contains("fade-in-section")) onResize();
    };
    document.addEventListener("transitionend", onTransitionEnd, { passive: true });

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      // Fires once on observe() as well, which covers the first measurement.
      observer = new ResizeObserver(onResize);
      observer.observe(document.body);
    }

    // First read deferred to a frame so it does not force layout during mount.
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (observer) observer.disconnect();
      document.removeEventListener("transitionend", onTransitionEnd);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div className="scroll-progress" aria-hidden="true">
      <div
        className="scroll-progress-bar"
        style={{ transform: `scaleX(${progress / 100})` }}
      />
    </div>
  );
};

export default ScrollProgress;
