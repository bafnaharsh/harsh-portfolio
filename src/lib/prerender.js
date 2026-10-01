// Which pages the build pre-renders to static HTML, and where each one lives
// in dist/. Shared by scripts/prerender.mjs (writes the files),
// scripts/generate-agent-assets.mjs (points _redirects at them) and
// src/main.jsx (decides between hydrating and a fresh render). Pure, no DOM.
import { routes } from "../data/portfolio.js";

/**
 * Pages that are pre-rendered and served (via _redirects) but deliberately
 * left out of the sitemap and the agent documents: the /reels feed is a
 * presentation of the same content, not new content.
 */
export const extraPrerenderRoutes = ["/reels"];

/** Every sitemap route plus the extras: "/", "/photography", "/resume", "/certificate/<slug>", "/reels". */
export const prerenderRoutes = () => [...routes().map((r) => r.path), ...extraPrerenderRoutes];

/** dist/-relative file for a pre-rendered route: index.html, resume.html, certificate/<slug>.html. */
export const prerenderFile = (path) => (path === "/" ? "index.html" : `${path.slice(1)}.html`);

let known = null;

/**
 * The pre-rendered route whose markup a browser pathname renders, or null.
 * Trailing slashes are ignored and /cert/<slug> is the alias of
 * /certificate/<slug> (same component, same markup).
 */
export function prerenderPathFor(pathname) {
  if (!known) known = new Set(prerenderRoutes());
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  const page = path.replace(/^\/cert\//, "/certificate/");
  return known.has(page) ? page : null;
}
