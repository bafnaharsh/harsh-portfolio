import React from "react";
import { Link } from "../lib/router";
import { useScrollDim } from "../hooks/useScrollDim";

// The floating "doomscroll" shortcut to /reels. Its own component so that
// stepping back while the visitor reads re-renders this pill, not the page.
const ReelsPill = () => {
  const dim = useScrollDim();
  return (
    <aside className="reels-shortcut" aria-label="Shortcut">
      <Link to="/reels" className={`reels-pill${dim ? " reels-pill--dim" : ""}`}>
        <span className="reels-pill-dot" aria-hidden="true" />
        doomscroll
      </Link>
    </aside>
  );
};

export default ReelsPill;
