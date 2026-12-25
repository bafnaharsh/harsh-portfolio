// Build-time renderer (never shipped to browsers). `npm run build` bundles
// this for Node (`vite build --ssr src/entry-server.jsx --outDir dist-ssr`)
// and scripts/prerender.mjs calls render() once per page, writing the markup
// into that page's HTML file, which src/main.jsx then hydrates.
import React from "react";
import { renderToString } from "preact-render-to-string";
import App from "./App";
import { Router } from "./lib/router";
import { matchPage } from "./pages";

/** The app's markup for `url`: the same tree src/main.jsx renders in the browser. */
export async function render(url) {
  const { pathname, search } = new URL(url, "http://x");
  await matchPage({ pathname, search }).page.load();
  return renderToString(
    <Router url={url}>
      <App />
    </Router>
  );
}

/**
 * The /reels feed with only its first reel: what a phone opening "/" sees while
 * the feed's code loads. scripts/prerender.mjs puts it in index.html.
 */
export async function renderReelsBoot() {
  const { default: Reels } = await import("./components/Reels");
  return renderToString(
    <Router url="/reels">
      <Reels boot />
    </Router>
  );
}
