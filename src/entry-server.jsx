// Build-time renderer (never shipped to browsers). `npm run build` bundles
// this for Node (`vite build --ssr src/entry-server.jsx --outDir dist-ssr`)
// and scripts/prerender.mjs calls render() once per page, writing the markup
// into that page's HTML file, which src/main.jsx then hydrates.
import React from "react";
import { prerender } from "react-dom/static";
import { StaticRouter } from "react-router-dom";
import App from "./App";

/**
 * The app's markup for `url`, the same tree src/main.jsx renders in the
 * browser (StrictMode + router + App). react-dom/static's prerender() waits
 * for every Suspense boundary, so the code-split pages (React.lazy) are
 * rendered in full rather than as their null fallback.
 */
export async function render(url) {
  const errors = [];
  const { prelude } = await prerender(
    <React.StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </React.StrictMode>,
    {
      // Never outline a Suspense boundary: by default a boundary over ~12 kB
      // is emitted as a hidden <div> plus an inline script that moves it into
      // place (and React 19.2 throttles that reveal), so the homepage text
      // would not paint with the HTML. render() also asserts it below.
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      onError(error) {
        errors.push(error);
      },
    }
  );
  const html = await new Response(prelude).text();
  if (errors.length) throw errors[0];
  // Static, in-place markup only: no streaming instructions or placeholders.
  if (/<script|<template|<!--\$[?!]|hidden id="S:/.test(html)) {
    throw new Error(`render(${url}): output contains streaming boundary markup`);
  }
  return html;
}
