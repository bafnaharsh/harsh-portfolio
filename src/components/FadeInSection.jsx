import React, { useState, useRef, useEffect, useLayoutEffect, memo } from "react";

// If IntersectionObserver isn't available, content is shown immediately.
const supportsIO = typeof IntersectionObserver !== "undefined";

// True only while the app's first commit is being laid out. Blocks that are
// already on screen at that moment (the hero, and whatever else the first
// viewport shows) are revealed before the first paint instead of starting
// at opacity 0 and waiting for the observer, so the landing view never paints
// blank. Anything mounted later (a newly selected experience tab, content
// further down) keeps the fade.
let firstCommit = true;

// `as` picks the element that fades (default <div>). Pass as="li" inside a
// <ul> so the list keeps <li> as its direct children.
function FadeInSection({ as, delay, children }) {
  const Tag = as || "div";
  const [isVisible, setVisible] = useState(!supportsIO);
  const domRef = useRef();

  useLayoutEffect(() => {
    if (!firstCommit || !supportsIO) return;
    setTimeout(() => {
      firstCommit = false;
    }, 0);
    const node = domRef.current;
    if (!node) return;
    // Same line the observer uses: the top 90% of the viewport.
    const r = node.getBoundingClientRect();
    if (r.height > 0 && r.top < window.innerHeight * 0.9 && r.bottom > 0) setVisible(true);
  }, []);

  useEffect(() => {
    const node = domRef.current;
    if (!node || !supportsIO) return;

    // Reveal once the block is ~10% of a screen inside the viewport rather
    // than at its first pixel, so the fade plays where it can be seen.
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(node);
          }
        });
      },
      { rootMargin: "0px 0px -10% 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      className={`fade-in-section ${isVisible ? "is-visible" : ""}`}
      style={{ transitionDelay: delay }}
      ref={domRef}
    >
      {children}
    </Tag>
  );
}

export default memo(FadeInSection);
