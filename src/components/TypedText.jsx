import React, { memo, useEffect, useRef } from "react";

// Types `text` out once, one character every 30-90 ms: the timing
// react-type-animation used at its default speed.
const BASE_MS = 60;

const TypedText = ({ text }) => {
  const ref = useRef(null);

  useEffect(() => {
    const chars = [...text];
    let shown = 0;
    let timer = 0;
    const step = () => {
      shown += 1;
      if (ref.current) ref.current.textContent = chars.slice(0, shown).join("");
      if (shown < chars.length) timer = setTimeout(step, BASE_MS * (0.5 + Math.random()));
    };
    step();
    return () => clearTimeout(timer);
  }, [text]);

  return <span ref={ref} />;
};

export default memo(TypedText);
