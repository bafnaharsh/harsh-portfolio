import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { staticHeadHtml } from './src/lib/seo.js'

// Injects the <head> metadata block (title, description, canonical, Open
// Graph, Twitter, Person JSON-LD) into index.html from src/data/portfolio.js,
// so the identity facts crawlers see without JavaScript come from the same
// single source of truth as the rest of the site.
const portfolioHead = () => ({
  name: 'portfolio-head',
  transformIndexHtml(html) {
    if (!html.includes('<!--%PORTFOLIO_HEAD%-->')) {
      throw new Error('index.html is missing the <!--%PORTFOLIO_HEAD%--> placeholder')
    }
    return html.replace('<!--%PORTFOLIO_HEAD%-->', staticHeadHtml())
  },
})

// Preloads the ASCII portrait's particle module for the current viewport in
// parallel with the main bundle. Without this the module is only discovered
// when the app's JS runs its dynamic import(), one full round trip after the
// main bundle has arrived (a chained request on slow networks). The media
// queries mirror calculateSize() in src/components/AsciiPortrait.jsx, so a
// browser fetches exactly one of the three sizes (the others still load on
// demand if the window is resized across a breakpoint).
const ASCII_MEDIA = {
  220: '(max-width: 480px)',
  280: '(min-width: 480.02px) and (max-width: 768px)',
  400: '(min-width: 768.02px)',
}
const asciiPreload = () => {
  let base = '/'
  return {
    name: 'ascii-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const tags = []
        for (const chunk of Object.values(ctx.bundle)) {
          if (chunk.type !== 'chunk' || !chunk.facadeModuleId) continue
          const match = /asciiBlob(\d+)\.js$/.exec(chunk.facadeModuleId)
          if (!match || !ASCII_MEDIA[match[1]]) continue
          tags.push({
            tag: 'link',
            attrs: {
              rel: 'modulepreload',
              crossorigin: true,
              href: base + chunk.fileName,
              media: ASCII_MEDIA[match[1]],
            },
            injectTo: 'head',
          })
        }
        if (tags.length !== Object.keys(ASCII_MEDIA).length) {
          throw new Error(`ascii-preload: expected ${Object.keys(ASCII_MEDIA).length} asciiBlob chunks, found ${tags.length}`)
        }
        return { html, tags }
      },
    },
  }
}

// https://vite.dev/config/
//
// `npm run build` runs two builds with this config: the browser build into
// dist/, then `vite build --ssr src/entry-server.jsx --outDir dist-ssr`, a
// Node bundle that scripts/prerender.mjs uses to write each page's HTML and
// then deletes. The SSR build skips what only makes sense for the browser.
export default defineConfig(({ isSsrBuild }) => ({
  base: '/',
  plugins: [react(), portfolioHead(), asciiPreload()],
  server: {
    host: true,
    port: 5173
  },
  build: isSsrBuild ? {
    copyPublicDir: false,
    emptyOutDir: true,
  } : {
    target: 'es2020',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 700,
    // dist/.vite/manifest.json: scripts/prerender.mjs reads it to link each
    // code-split page's CSS (and preload its JS) in that page's HTML, then
    // deletes it.
    manifest: true,
    rollupOptions: {
      output: {
        // Split heavy, stable vendor libraries into their own long-cached
        // chunks so app code changes don't invalidate them. Keyed on the
        // resolved module id, so a rule for a package the app no longer
        // imports (e.g. @mui/*, bootstrap) simply never matches and produces
        // no chunk; nothing here references a package by import.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) {
            return 'react-vendor';
          }
          // Everything else (react-markdown and its parser chain, small
          // utilities) is left to the bundler so lazily-imported features
          // keep their dependencies in their own lazy chunk instead of
          // inflating the initial page load.
          return undefined;
        },
      },
    },
  },
}))
