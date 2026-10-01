// Build step: pre-render every human page to static HTML so its text paints
// before any JavaScript runs; src/main.jsx then hydrates it. Runs after both
// Vite builds (see package.json "build"):
//
//   dist/index.html                    template from the browser build ("/")
//   dist/.vite/manifest.json           which CSS/JS each code-split page needs
//   dist-ssr/entry-server.js           render(url) -> markup (src/entry-server.jsx)
//
// and writes, for each route in src/lib/prerender.js (the sitemap routes):
//
//   dist/index.html                    /
//   dist/photography.html              /photography
//   dist/resume.html                   /resume
//   dist/certificate/<slug>.html       /certificate/<slug> (and /cert/<slug>)
//
// Each file is the template with that route's <head> metadata, the CSS (and a
// modulepreload) for its code-split page component, and the rendered markup
// inside <div id="root" data-prerendered="<route>">. _redirects (written by
// generate-agent-assets.mjs) rewrites the clean URLs to these files with a
// 200, so canonical URLs never change. dist-ssr/ and dist/.vite/ are deleted
// at the end: neither is published.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { staticHeadHtml } from "../src/lib/seo.js";
import { prerenderFile, prerenderRoutes } from "../src/lib/prerender.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const SSR_DIR = join(ROOT, "dist-ssr");
const MANIFEST = join(DIST, ".vite", "manifest.json");

const fail = (msg) => {
  console.error(`prerender: ${msg}`);
  process.exit(1);
};

for (const p of [join(DIST, "index.html"), MANIFEST, join(SSR_DIR, "entry-server.js")]) {
  if (!existsSync(p)) fail(`${p} not found — run both vite builds first (npm run build)`);
}

const template = readFileSync(join(DIST, "index.html"), "utf8");
const ROOT_DIV = '<div id="root"></div>';
const homeHead = staticHeadHtml("/");
if (!template.includes(ROOT_DIV)) fail(`dist/index.html has no empty ${ROOT_DIV}`);
if (!template.includes(homeHead)) fail("dist/index.html does not contain the portfolioHead block");

// The page component each route renders through React.lazy (App.jsx). Its
// chunk's CSS is otherwise only requested once its JS has loaded, which would
// paint the pre-rendered markup unstyled first.
const LAZY_PAGE = {
  "/photography": "src/components/PhotographyGallery.jsx",
  "/resume": "src/components/ResumeViewer.jsx",
  "/reels": "src/components/Reels.jsx",
};
const lazyPageFor = (route) =>
  LAZY_PAGE[route] ?? (route.startsWith("/certificate/") ? "src/components/CertificateViewer.jsx" : null);

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const chunkAssets = (key) => {
  const css = new Set();
  const js = new Set();
  const visit = (k) => {
    const chunk = manifest[k];
    if (!chunk) fail(`${k} is not in the Vite manifest (renamed? update LAZY_PAGE)`);
    if (js.has(chunk.file)) return;
    js.add(chunk.file);
    (chunk.css || []).forEach((f) => css.add(f));
    (chunk.imports || []).forEach(visit);
  };
  visit(key);
  return { css: [...css], js: [...js] };
};

// Links for a route's lazy page, minus anything the template already loads.
const pageLinks = (route) => {
  const key = lazyPageFor(route);
  if (!key) return "";
  const { css, js } = chunkAssets(key);
  const href = (f) => `/${f}`;
  const tags = [
    ...css.filter((f) => !template.includes(`"${href(f)}"`)).map((f) => `<link rel="stylesheet" crossorigin href="${href(f)}">`),
    ...js.filter((f) => !template.includes(`"${href(f)}"`)).map((f) => `<link rel="modulepreload" crossorigin href="${href(f)}">`),
  ];
  return tags.map((t) => `\n    ${t}`).join("");
};

const { render } = await import(pathToFileURL(join(SSR_DIR, "entry-server.js")).href);

const written = [];
for (const route of prerenderRoutes()) {
  const markup = await render(route);
  if (!markup || !markup.includes('id="content"')) fail(`${route} rendered no page content`);
  const html = template
    .replace(homeHead, () => staticHeadHtml(route))
    .replace(/\n\s*<\/head>/, (end) => pageLinks(route) + end)
    // /reels is set in the system font (Instagram look); preloading NTR
    // there only earns a "preloaded but unused" console warning.
    .replace(/\n\s*<link\s+rel="preload"[^>]*NTR-Regular\.woff2[^>]*>/, (tag) => (route === "/reels" ? "" : tag))
    .replace(ROOT_DIV, () => `<div id="root" data-prerendered="${route}">${markup}</div>`);
  const file = prerenderFile(route);
  mkdirSync(dirname(join(DIST, file)), { recursive: true });
  writeFileSync(join(DIST, file), html);
  written.push(`${file}  (${(Buffer.byteLength(html) / 1024).toFixed(1)} kB)`);
}

rmSync(SSR_DIR, { recursive: true, force: true });
rmSync(join(DIST, ".vite"), { recursive: true, force: true });

console.log(`prerender: wrote ${written.length} pages\n  ` + written.join("\n  "));
