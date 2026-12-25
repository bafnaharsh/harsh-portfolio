# Harsh Bafna — Portfolio

🔗 **Live site:** [bafnaaharsh.netlify.app](https://bafnaaharsh.netlify.app)

A React + Vite single-page portfolio that is readable by people and by AI agents from the same source of truth.

---

## 🛠️ Tech stack

| Layer        | Choice                                                                          |
| ------------ | ------------------------------------------------------------------------------- |
| Build tool   | [Vite 8](https://vite.dev/) + `@prefresh/vite` (live reload while editing)      |
| UI library   | [Preact 11](https://preactjs.com/) through its React-compatible build: the source is plain React |
| Routing      | `src/lib/router.jsx` + `src/pages.js` — seven fixed routes, no library          |
| Components   | Hand-written, no component library                                              |
| Agent view   | `src/lib/miniMarkdown.jsx` — covers exactly the markdown `src/lib/markdown.js` writes |
| Animation    | CSS + canvas 2D in a worker                                                     |
| Linting      | [ESLint 9](https://eslint.org/) flat config                                     |
| Verification | [Playwright](https://playwright.dev/) — local checks only                       |
| Hosting      | [Netlify](https://www.netlify.com/) — static `dist/` + two Deno Edge Functions  |

## ✨ Features

- **Hero** — an interactive ASCII portrait on a `<canvas>`: glyph particles fly into place and repel from the pointer, under a typed greeting.
- **Sections** — About, Experience, Projects, Certifications, Education, Photography and Credits, every one of them rendered from the same data file.
- **Experience** — tabs per company (vertical on desktop, scrollable on phones) with a **View internship certificate** button that opens the PDF in a modal.
- **Projects** — a carousel showing 1 / 2 / 3 cards by viewport width, driven by arrows, dots, ← → keys and pointer swipe.
- **Certifications** — pills that open a PDF modal with a copy-to-clipboard shareable link, plus standalone `/certificate/<slug>` routes (and `/cert/<slug>` aliases).
- **Photography** — a strip on the home page and a full `/photography` gallery, both feeding a lightbox with ← → navigation and Escape-to-close.
- **Resume** — a `/resume` route with the PDF inline, and a hero button that opens the same PDF in a modal.
- **Reels** — a phone-first, Instagram-style vertical feed of the portfolio at `/reels` (swipe, double-tap to like, tap to mute; each reel has its own generated loop). Phones open it first; the **doomscroll** pill opens it from the page.
- **Human / Agent pill** — switches the page to `?view=agent`, the same portfolio data rendered as a markdown document with a *Copy raw Markdown* button.
- **Real 404 and per-route metadata** — unknown paths return HTTP 404 from `public/404.html`, and title, canonical, OG/Twitter tags and JSON-LD update on every route change.
- **Hover previews** — small "what does this do" cards on the navbar and hero links, with thumbnails from `public/previews/`.
- **Accessible and light** — focus-visible rings, `aria-label`s and Escape-to-close on both overlays, `prefers-reduced-motion` honoured, AVIF images (WebP fallback) with fixed dimensions, lazy routes.

## 🧭 Single source of truth

**`src/data/portfolio.js`** holds every fact the site states — `profile`, `about`, `links`, `experience`, `projects`, `skills`, `education`, `certifications`, `photography`, `credits`, `meta` — plus `SITE_URL`, `getCertificateBySlug()` and `routes()`. It is pure data, so plain Node can import it at build time. Everything else derives from it: the React components, the Agent view via `src/lib/markdown.js`, the head metadata via `src/lib/seo.js` (injected at build time by the `portfolio-head` Vite plugin, updated per route by `src/hooks/useRouteMeta.js`), and every file `scripts/generate-agent-assets.mjs` writes.

## 🏗️ Build pipeline

`npm run build` (what Netlify runs) does four steps:

1. `vite build` — the browser bundle into `dist/`, plus `dist/.vite/manifest.json`.
2. `vite build --ssr src/entry-server.jsx --outDir dist-ssr` — a Node bundle of the same app with `render(url)` (it loads that page's code, then uses `preact-render-to-string`).
3. `node scripts/prerender.mjs` — renders every sitemap route into static HTML: `dist/index.html` (`/`), `photography.html`, `resume.html`, `reels.html` and `certificate/<slug>.html`, each with that route's `<head>` metadata (`staticHeadHtml(route)`), the font and the CSS rules it uses inlined (`scripts/critical-css.mjs`; the full stylesheets load without blocking), and the markup inside `<div id="root" data-prerendered="<route>">`. `index.html` also carries the first reel in a `<template>` (see Loading). It then deletes `dist-ssr/` and `dist/.vite/` (gitignored, never published).
4. `node scripts/generate-agent-assets.mjs` — the agent endpoints below, the sitemap and `_redirects`, which rewrites each clean URL (and `/cert/<slug>`) to its pre-rendered file with a `200`, so canonical URLs never change.

In the browser `src/main.jsx` hydrates (`hydrateRoot`) when `#root`'s `data-prerendered` is the page the current URL renders, and otherwise — `?view=agent`, the dev server, a host serving another route's HTML — clears `#root` and renders fresh (`createRoot`). Components must render the same markup on the server and in the browser's first render, and Preact does **not** warn when they don't: anything that depends on the viewport or on browser APIs is read in effects or through `src/hooks/useClientStore.js` / `useHydrated.js`, and the CSS covers that first frame with the same breakpoints.

## ⚡ Loading

Most visits to a quiet site reach a Netlify edge node that has not cached the files they ask for, which costs roughly 400 ms per *step* (measured), however small the file. So the first paint needs exactly one file, the HTML:

- **Fonts and critical CSS are inlined** in every page. A new font goes through `index.html` (the `@font-face` rules) and `scripts/prerender.mjs`.
- **Phones opening `/`** get the reels without a second page load: the script in `index.html` changes the address to `/reels` and shows the first reel from the `<template>` in the same file, and the feed takes over in place once its code arrives (if it cannot be fetched, `/reels` loads as a page of its own, with every reel in its HTML).
- **The homepage skips laying out its offscreen sections** until the page is idle or the visitor does something (`settled` in `index.html`, `src/App.css`).
- **A page's code is fetched on hover or touch**, and the current page stays up until the next one is ready.
- **Photos** go through `src/components/Photo.jsx`: AVIF at the size shown, WebP for browsers without it.
- **PDFs** go through `src/components/PdfFrame.jsx`: the browser's viewer on a computer, a picture of the first page that opens the PDF on a touch screen (Chrome on Android cannot show a PDF inside a page). There, **Share PDF** (`SharePdf.jsx`) hands the PDF file itself to the phone's share sheet, or its address where a browser cannot share files.

## 🤖 Agent-readable endpoints

`npm run build` writes these into `dist/` from the same data:

| Path                                   | Type                       | What it is                                                        |
| -------------------------------------- | -------------------------- | ----------------------------------------------------------------- |
| `/llms.txt`                            | `text/plain`               | Plain-text summary of the whole profile                           |
| `/api/profile.json`                    | `application/json`         | Role, links, skills, experience, education, certifications        |
| `/api/projects.json`                   | `application/json`         | All projects, plus one `/api/projects/<slug>.json` each           |
| `/_md/*.md`                            | `text/markdown`            | `index`, `resume`, `photography` and one per certificate          |
| `/.well-known/api-catalog`             | `application/linkset+json` | RFC 9727 linkset, served by the `api-catalog` edge function       |
| `/.well-known/ard.json`                | `application/json`         | Agentic Resource Discovery catalog (legacy mirror: `ai-catalog.json`) |
| `/.well-known/agent-skills/index.json` | `application/json`         | Agent Skills Discovery index, alongside its `SKILL.md`            |
| `/sitemap.xml`                         | `application/xml`          | Every route from `routes()`                                       |

`netlify/edge-functions/markdown-negotiation.ts` returns the matching markdown document when a request asks for it; in a browser, append **`?view=agent`** to any route for the same document rendered on the page.

```sh
curl -H "Accept: text/markdown" https://bafnaaharsh.netlify.app/
```

`public/robots.txt` carries `Content-Signal:`, per-bot `Allow:`, `Sitemap:` and `Agentmap:` lines, and `public/_headers` advertises the same documents through `Link:` headers (`rel="alternate"`, `rel="api-catalog"`, `rel="ard"`, `rel="ai-catalog"`) on every response.

## ☁️ Netlify

- **`netlify.toml`** — `npm run build`, publish `dist/`, Node 22. Netlify builds straight from the repo; no environment variables or secrets are used.
- **`_redirects`** (generated) — one `200` rewrite per real route to its pre-rendered HTML file, then `/* /404.html 404` so unknown paths are a genuine 404 rather than a soft SPA one.
- **`public/_headers`** — `nosniff` and `Referrer-Policy` everywhere, the `Link:` alternates, content types + CORS + `max-age=3600` for the agent endpoints, and immutable caching for the content-hashed `/assets/*.js` and `*.css` only. Images keep their filenames, so browsers reuse them for a day and then refresh them in the background for a week: a replaced photo can take a day to show for returning visitors (rename it to show at once).
- **Edge functions** — `markdown-negotiation.ts` (Accept negotiation) and `api-catalog.ts` (guarantees `application/linkset+json` on the extensionless well-known path).
- `npm run dev` and `vite preview` serve the app only — only **`netlify serve`** runs the redirects, headers and edge functions locally.

## 🚀 Getting started

```sh
npm install
npm run dev        # Vite dev server on http://localhost:5173
```

```sh
npm install -g netlify-cli
netlify serve      # builds, then serves the full stack at http://localhost:8888
```

## 📦 Scripts

| Command                              | What it does                                                               |
| ------------------------------------ | --------------------------------------------------------------------------- |
| `npm run dev`                        | Vite dev server                                                             |
| `npm run build`                      | Browser + SSR `vite build`, `scripts/prerender.mjs`, then `scripts/generate-agent-assets.mjs` (see Build pipeline) |
| `npm run preview`                    | `vite preview` over the built `dist/`                                       |
| `npm run lint`                       | `eslint .`                                                                  |
| `npm test`                           | Unit tests (Node's built-in runner, Node >= 22.18): reel stats, music themes, hash decoding, markdown negotiation, the Agent view's markdown renderer |
| `npm run verify`                     | Playwright route + view-pill regression check — needs the site **already running** (`scripts/verify.mjs [baseUrl]`, default `http://localhost:8888`) |
| `node scripts/optimize-images.mjs`   | Make the WebP and AVIF sizes of every photo (`--dry-run` reports only, `--dims <file…>` prints pixel sizes). AVIF needs `ffmpeg` on the PATH |
| `node scripts/generate-previews.mjs` | Regenerate the hover-preview thumbnails in `public/previews/` and the first-page picture next to every PDF (`pages` for those only, `--headed` to watch) |

## ✏️ Editing content

Change **`src/data/portfolio.js`** — the UI, the Agent view, `llms.txt`, the JSON API, the discovery documents, the sitemap, `_redirects` and the head metadata all follow on the next build.

- **Add a project** — append to `projects` with a unique `slug`, then map that slug to an icon in `PROJECT_ICONS` in `src/components/Projects.jsx`.
- **Add a certificate** — drop the PDF in `public/certs/`, append to `certifications` with `slug`, `name`, `issuer` and `file`, then map the slug to an icon in `ICONS` in `src/data/certificates.js`. Run `node scripts/generate-previews.mjs pages` for the picture phones show (smaller if `ffmpeg` is installed), and add the size it prints to `pdfPages` in `portfolio.js`.
- **Add a photo** — put the image in `public/assets/photography/`, run `node scripts/optimize-images.mjs`, then add `src`, `title`, `width`, `height` and the `variants` it prints to `photography.photos`. Every size needs its `.avif`, so commit all the files it writes.
- **Résumé** — the PDF is `public/HarshBafna.pdf`, referenced once as `links.resume`. After replacing it, run `node scripts/generate-previews.mjs resume pages`.

## 📄 License

All rights reserved © Harsh Bafna.
