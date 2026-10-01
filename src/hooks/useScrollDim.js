import { useEffect, useState } from "react";

// True while the visitor is reading their way down the page (scrolled past
// the first screen and heading down), false as soon as they scroll back up
// or return near the top. The fixed controls use it to fade back instead
// of sitting at full strength over the content the whole way down.
// Starts false, which is also what the pre-rendered HTML shows.
export function useScrollDim() {
  const [dim, setDim] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (y <= 160) setDim(false);
      else if (y > last + 2) setDim(true);
      else if (y < last - 2) setDim(false);
      last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return dim;
}
