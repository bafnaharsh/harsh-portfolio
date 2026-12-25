import React, { useState, useRef, useEffect, useLayoutEffect, memo } from "react";

// Capability check, made per call rather than at module scope: the
// build-time pre-render (no DOM) and the browser's first render must produce
// identical markup.
const supportsIO = () => typeof IntersectionObserver !== "undefined";

// True only while the app's first commit is being laid out (or hydrated).
// Blocks rendered in that commit start visible - which is also what the
// pre-rendered HTML shows, so the landing view paints with its text before
// any JavaScript runs - and the layout effect below then hides, before the
// next paint, the ones that are not on screen yet, so they keep their fade-in
// for when they are scrolled to. Anything mounted later (a newly selected
// experience tab, a client-side route change) starts hidden and fades in.
let firstCommit = true;

// `as` picks the element that fades (default <div>). Pass as="li" inside a
// <ul> so the list keeps <li> as its direct children.
function FadeInSection({ as, delay, children }) {
  const Tag = as || "div";
  // Without IntersectionObserver content is simply shown. (Both values are
  // true in the first commit, so server and hydration markup still agree.)
  const [isVisible, setVisible] = useState(() => firstCommit || !supportsIO());
  const domRef = useRef();

  useLayoutEffect(() => {
    if (!firstCommit) return;
    setTimeout(() => {
      firstCommit = false;
    }, 0);
    const node = domRef.current;
    if (!node || !supportsIO()) return;
    // Anything already (even partly) on screen stays as painted; the rest is
    // hidden until the observer reveals it.
    // The browser has not laid out the far-off sections yet (App.css): they are
    // off screen, and measuring them would force exactly that work.
    if (node.checkVisibility?.({ contentVisibilityAuto: true }) === false) {
      setVisible(false);
      return;
    }
    const r = node.getBoundingClientRect();
    const onScreen = r.height > 0 && r.top < window.innerHeight && r.bottom > 0;
    if (!onScreen) setVisible(false);
  }, []);

  useEffect(() => {
    const node = domRef.current;
    if (!node || !supportsIO()) return undefined;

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
