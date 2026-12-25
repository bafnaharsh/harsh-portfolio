import { defineConfig } from 'vite'
import prefresh from '@prefresh/vite'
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
  280: '(min-width: 480.02px) and (max-width: 991px)',
  400: '(min-width: 991.02px)',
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
  // The source is plain React, bundled with Preact's compatible build, which is
  // a tenth of the size. (These lines are what @preact/preset-vite does for this
  // site; the preset also installs a prerenderer with known vulnerabilities.)
  resolve: {
    alias: {
      'react-dom': 'preact/compat',
      'react/jsx-runtime': 'preact/jsx-runtime',
      react: 'preact/compat',
    },
  },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  optimizeDeps: { include: ['preact', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'] },
  // prefresh: components update in place while editing (dev server only).
  plugins: [prefresh(), portfolioHead(), asciiPreload()],
  // Bundle everything into the build-time renderer too, so it gets the same
  // mapping instead of Node resolving packages on its own.
  ssr: { noExternal: true },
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
    // dist/.vite/manifest.json: scripts/prerender.mjs reads it to link each
    // code-split page's CSS (and preload its JS) in that page's HTML, then
    // deletes it.
    manifest: true,
  },
}))
