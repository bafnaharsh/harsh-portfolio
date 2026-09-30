import React, { useState, useRef, useEffect, memo } from "react";

// If IntersectionObserver isn't available, content is shown immediately.
const supportsIO = typeof IntersectionObserver !== "undefined";

// `as` picks the element that fades (default <div>). Pass as="li" inside a
// <ul> so the list keeps <li> as its direct children.
function FadeInSection({ as, delay, children }) {
  const Tag = as || "div";
  const [isVisible, setVisible] = useState(!supportsIO);
  const domRef = useRef();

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
