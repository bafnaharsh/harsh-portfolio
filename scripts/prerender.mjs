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
//   dist/reels.html                    /reels
//
// Each file is the template with that route's <head> metadata, the CSS it needs
// inlined, preloads for its code, and the rendered markup inside
// <div id="root" data-prerendered="<route>">. _redirects (written by
// generate-agent-assets.mjs) rewrites the clean URLs to these files with a
// 200, so canonical URLs never change. dist-ssr/ and dist/.vite/ are deleted
// at the end: neither is published.
//
// Why inline the CSS and the 12 kB font: on a quiet site most visits reach a
// Netlify edge node that has not cached the file they ask for, which costs
// ~400 ms per step. A separate stylesheet made that two steps (HTML, then CSS)
// before anything could paint. A separate font is worse than its size: Chrome
// holds the first paint 100 ms for a preloaded one, and text painted without it
// is laid out a second time when it lands.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { staticHeadHtml } from "../src/lib/seo.js";
import { prerenderFile, prerenderRoutes } from "../src/lib/prerender.js";
import { criticalCss } from "./critical-css.mjs";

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

const ROOT_DIV = '<div id="root"></div>';
const homeHead = staticHeadHtml("/");
// The comments in index.html are for whoever edits it, not for every visitor.
// (homeHead carries its own; it is swapped out whole below, so keep it intact.)
const template = readFileSync(join(DIST, "index.html"), "utf8")
  .split(homeHead)
  .map((part) => part.replace(/<!--[\s\S]*?-->\s*/g, ""))
  .join(homeHead);
if (!template.includes(ROOT_DIV)) fail(`dist/index.html has no empty ${ROOT_DIV}`);
if (!template.includes(homeHead)) fail("dist/index.html does not contain the portfolioHead block");

// The page component each route loads on demand (src/pages.js); "/" is in the
// main bundle.
const REELS = "src/components/Reels.jsx";
const LAZY_PAGE = {
  "/photography": "src/components/PhotographyGallery.jsx",
  "/resume": "src/components/ResumeViewer.jsx",
  "/reels": REELS,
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
  const extra = (files) => files.filter((f) => !template.includes(`"/${f}"`));
  return { css: extra([...css]), js: extra([...js]) };
};

const FONT = "/fonts/NTR-Regular.woff2";
const FONT_FACES = /\s*<style>\s*@font-face[\s\S]*?<\/style>/;
const FONT_PRELOAD = /\s*<link\s+rel="preload"[^>]*NTR-Regular\.woff2[^>]*>/;
if (!FONT_FACES.test(template) || !FONT_PRELOAD.test(template)) fail("the NTR font block in index.html has changed");
const fontData = `data:font/woff2;base64,${readFileSync(join(DIST, FONT)).toString("base64")}`;
// Chrome only decodes a font once some text asks for it, one frame too late even
// for an inlined one: ask up front, so that the first frame is already in NTR.
const inlineFont =
  FONT_FACES.exec(template)[0].trim().replace(/\n\s+/g, " ").replace(FONT, fontData) +
  `<script>document.documentElement.classList.contains("phone-boot")||document.fonts?.load("1em NTR")</script>`;
if (!inlineFont.includes(fontData)) fail("could not inline the NTR font");

const readCss = (href) => readFileSync(join(DIST, href), "utf8");
const STYLESHEET = /\s*<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g;
const sharedCss = [...template.matchAll(STYLESHEET)].map((m) => m[1]);
if (!sharedCss.length) fail("dist/index.html links no stylesheet");

// The full stylesheets still load, without blocking the first paint: dialogs,
// hover cards and the next page's styles come from there, cached for good.
// They must follow the inlined rules, or an inlined .fixed-top would beat a
// .navbar--open that only the full stylesheet has. And both must be in <head>:
// that is where the code-split pages' stylesheets are added later, which count
// on coming after these.
const deferredCss = (href) => `<link rel="stylesheet" href="/${href}" media="print" onload="this.media='all'">`;
const noScriptCss = (hrefs) => `<noscript>${hrefs.map((href) => `<link rel="stylesheet" href="/${href}">`).join("")}</noscript>`;

const { render, renderReelsBoot } = await import(pathToFileURL(join(SSR_DIR, "entry-server.js")).href);

// What a phone opening "/" shows straight away: the first reel, inert inside a
// <template> until the script in index.html decides this visit is a phone.
const reelsAssets = chunkAssets(REELS);
const bootMarkup = await renderReelsBoot();
const bootCss = criticalCss([...sharedCss, ...reelsAssets.css].map(readCss).join(""), bootMarkup);
const reelsBoot =
  `<template id="reels-boot"><div id="reels-boot-view"><style>${bootCss}</style>${bootMarkup}</div></template>` +
  `<script>if(document.documentElement.classList.contains("phone-boot"))document.body.append(document.getElementById("reels-boot").content)</script>`;
const reelsBootList = `<script>window.REELS_BOOT=${JSON.stringify([...reelsAssets.css, ...reelsAssets.js].map((f) => `/${f}`))}</script>`;

const written = [];
for (const route of prerenderRoutes()) {
  const markup = await render(route);
  if (!markup || !markup.includes('id="content"')) fail(`${route} rendered no page content`);

  const key = lazyPageFor(route);
  const own = key ? chunkAssets(key) : { css: [], js: [] };
  const stylesheets = [...sharedCss, ...own.css];
  const critical = criticalCss(stylesheets.map(readCss).join(""), markup);
  const isHome = route === "/";

  let html = template
    .replace(homeHead, () => staticHeadHtml(route))
    .replace(STYLESHEET, "")
    .replace(/\s*<\/head>/, () =>
      [
        "",
        ...own.js.map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`),
        "</head>",
      ].join("\n    ")
    );

  let styles = [`<style>${critical}</style>`, ...stylesheets.map(deferredCss)].join("\n    ");
  // Phones never see the homepage's own markup, so their first reel goes ahead of
  // it and of its styles: it fits in the first round trip. That puts the styles in
  // <body>, inert, for a script to move to the <head>.
  if (isHome) {
    styles = `<template id="page-css">${styles}</template><script>document.head.append(document.getElementById("page-css").content)</script>`;
  }
  styles += `\n    ${noScriptCss(stylesheets)}`;
  // /reels is set in the system font: it only needs NTR once the visitor moves on.
  if (route !== "/reels") {
    html = html.replace(FONT_FACES, "");
    styles = `${inlineFont}\n    ${styles}`;
  }
  html = html.replace(FONT_PRELOAD, "");

  if (isHome) {
    html = html
      .replace("<script>", () => `${reelsBootList}\n    <script>`)
      .replace("<body>", () => `<body>\n    ${reelsBoot}\n    ${styles}`);
  } else {
    html = html.replace("</head>", () => `  ${styles}\n  </head>`);
    // Only the homepage has the ASCII portrait.
    html = html.replace(/\s*<link rel="modulepreload"[^>]*asciiBlob[^>]*>/g, "");
  }

  html = html.replace(ROOT_DIV, () => `<div id="root" data-prerendered="${route}">${markup}</div>`);

  const inlined = html.indexOf(`<style>${critical}</style>`);
  if (inlined < 0 || html.indexOf(`href="/${stylesheets[0]}" media="print"`) < inlined) fail(`${route}: the full stylesheet must follow the inlined CSS`);

  const file = prerenderFile(route);
  mkdirSync(dirname(join(DIST, file)), { recursive: true });
  writeFileSync(join(DIST, file), html);
  written.push(`${file}  (${(Buffer.byteLength(html) / 1024).toFixed(1)} kB, ${(critical.length / 1024).toFixed(1)} kB of it CSS)`);
}

rmSync(SSR_DIR, { recursive: true, force: true });
rmSync(join(DIST, ".vite"), { recursive: true, force: true });

console.log(`prerender: wrote ${written.length} pages\n  ` + written.join("\n  "));
