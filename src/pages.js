// Which component a URL renders, and how its code is loaded. The homepage is in
// the main bundle; every other page is its own chunk.
import Home from "./components/Home";

const lazyPage = (importer) => {
  let component = null;
  let pending = null;
  return {
    /** The component if its code is here, else null. */
    get: () => component,
    // A failure is kept, so that a click after a failed preload loads the page
    // from the server. Trying again would show it unstyled if it was the
    // stylesheet that failed: Vite never requests one twice.
    load: () => (pending ??= importer().then((m) => (component = m.default))),
  };
};

const PAGES = {
  home: { get: () => Home, load: () => Promise.resolve(Home) },
  photography: lazyPage(() => import("./components/PhotographyGallery")),
  resume: lazyPage(() => import("./components/ResumeViewer")),
  certificate: lazyPage(() => import("./components/CertificateViewer")),
  // The /reels feed is full-screen with its own controls, so it is not a
  // "known" route: no navbar, scroll progress or view toggle there.
  reels: lazyPage(() => import("./components/Reels")),
  notFound: lazyPage(() => import("./components/NotFound")),
  // Agent (markdown) view: only loaded when ?view=agent is present.
  agent: lazyPage(() => import("./components/AgentView")),
};

/**
 * { page, known, isAgent, slug } for a location. `known` pages carry the navbar
 * chrome. A trailing slash is ignored, so /photography/ is /photography.
 */
export function matchPage({ pathname, search }) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const cert = /^\/cert(?:ificate)?\/([^/]+)$/.exec(path);
  const key =
    path === "/" ? "home"
    : path === "/photography" ? "photography"
    : path === "/resume" ? "resume"
    : path === "/reels" ? "reels"
    : cert ? "certificate"
    : "notFound";
  const known = key !== "reels" && key !== "notFound";
  const isAgent = known && new URLSearchParams(search).get("view") === "agent";
  return { page: PAGES[isAgent ? "agent" : key], known, isAgent, slug: cert?.[1] };
}

/** For the router: a promise while the page's code is loading, null when it is ready. */
export const preparePage = (location) => {
  const { page } = matchPage(location);
  return page.get() ? null : page.load();
};
