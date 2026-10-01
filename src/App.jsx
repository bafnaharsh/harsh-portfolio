import React, { Suspense, lazy, useEffect, useState } from "react";
import Intro from "./components/Intro";
import Experience from "./components/Experience";
import About from "./components/About";
import Projects from "./components/Projects";
import Education from "./components/Education";
import Photography from "./components/Photography";
import Credits from "./components/Credits";
import NavBar from "./components/NavBar";
import RobotGame from "./components/RobotGame";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollProgress from "./components/ScrollProgress";
import BackToTop from "./components/BackToTop";
import ViewModeToggle from "./components/ViewModeToggle";
import { useViewMode } from "./hooks/useViewMode";
import { useRouteMeta } from "./hooks/useRouteMeta";
import { useScrollDim } from "./hooks/useScrollDim";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import { scrollToInstantly, withInstantScroll } from "./utils/instantScroll";
import "./App.css";
import "./styles/Global.css";

// Route-level pages are code-split so they never weigh down the initial
// homepage bundle. RobotGame stays statically imported and always mounted so
// it can reliably manage its own show/hide via the `active` prop.
const PhotographyGallery = lazy(() => import("./components/PhotographyGallery"));
const CertificateViewer = lazy(() => import("./components/CertificateViewer"));
const ResumeViewer = lazy(() => import("./components/ResumeViewer"));
const NotFound = lazy(() => import("./components/NotFound"));
// The /reels feed is full-screen with its own controls, so it is not a
// "known route": no navbar, game, scroll progress or view toggle there.
const Reels = lazy(() => import("./components/Reels"));
// Agent (markdown) view — only loaded when ?view=agent is present.
const AgentView = lazy(() => import("./components/AgentView"));

// Route paths that actually render content (as opposed to falling through to
// the catch-all 404). Used to decide whether the navbar/game chrome, which
// only makes sense on real pages, should render at all. A trailing slash is
// ignored, as react-router and the pre-rendered page lookup ignore it, so
// /photography/ hydrates the same markup as /photography.
const isKnownRoute = (rawPathname) => {
  const pathname = rawPathname.replace(/\/+$/, "") || "/";
  return (
    pathname === "/" ||
    pathname === "/photography" ||
    pathname === "/resume" ||
    pathname.startsWith("/certificate/") ||
    pathname.startsWith("/cert/")
  );
};

// The pre-rendered page is readable (and scrollable) before the JavaScript
// arrives. A visitor who has already scrolled a freshly opened page by the
// time it hydrates keeps their place instead of being sent back to the top;
// reloads and back/forward still start at the top as before.
let firstLoad = true;
const scrolledBeforeHydration = () => {
  if (window.scrollY <= 0) return false;
  const nav = performance.getEntriesByType?.("navigation")?.[0];
  return nav?.type === "navigate";
};

function App() {
  const { pathname, hash } = useLocation();
  const [gameActive, setGameActive] = useState(false);
  // Fixed controls step back while the visitor reads down the page.
  const dim = useScrollDim();
  const knownRoute = isKnownRoute(pathname);
  const { view, setView, isAgent } = useViewMode();
  // Game mode is a human-view feature; switching to the agent view turns it
  // off, and coming back never resumes it.
  const showGame = knownRoute && !isAgent;
  const changeView = (next) => {
    if (next === "agent") setGameActive(false);
    setView(next);
  };

  const ContentRoot = isAgent && knownRoute ? "div" : "main";

  useRouteMeta(pathname);

  // On a route change (or first load) start at the top - instantly, since the
  // smooth root would otherwise animate the new page up from the old offset.
  // If the URL carries a #section (deep link, certificate "back" link, nav
  // link from another route) land on it instead, once the lazily rendered
  // page actually contains it — and once more after the web fonts swap in,
  // which shrinks the sections above by ~90px (unless the visitor has already
  // scrolled away from where we put them).
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : "";
    let frame = 0;
    let tries = 0;
    let target = null;
    let landedAt = -1;
    let visitorScrolled = false;
    const snap = () => {
      withInstantScroll(() => target.scrollIntoView({ block: "start" }));
      landedAt = window.scrollY;
    };
    // Re-snap only if nobody has scrolled since we landed. The browser's own
    // scroll anchoring also moves scrollY when the fonts swap in above the
    // target (the pre-rendered page can hydrate before they arrive), so a
    // visitor scrolling is told apart by their input, not by the offset alone.
    const INPUT = ["wheel", "touchmove", "keydown", "pointerdown"];
    const onInput = () => {
      visitorScrolled = true;
    };
    const realign = () => {
      if (target && (!visitorScrolled || Math.abs(window.scrollY - landedAt) < 2)) snap();
    };
    const fonts = document.fonts;
    const land = () => {
      target = id ? document.getElementById(id) : null;
      if (target) {
        snap();
        INPUT.forEach((type) => window.addEventListener(type, onInput, { capture: true, passive: true }));
        fonts?.ready.then(realign);
        fonts?.addEventListener?.("loadingdone", realign);
      } else if (id && tries++ < 60) {
        frame = requestAnimationFrame(land); // up to ~1s for Suspense
      } else if (!(firstLoad && scrolledBeforeHydration())) {
        scrollToInstantly(0);
      }
    };
    land();
    firstLoad = false;
    return () => {
      target = null;
      cancelAnimationFrame(frame);
      fonts?.removeEventListener?.("loadingdone", realign);
      INPUT.forEach((type) => window.removeEventListener(type, onInput, { capture: true }));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- route changes only
  }, [pathname]);

  return (
    <div className="App">
      <a className="skip-link" href="#content">Skip to content</a>
      {knownRoute && <ScrollProgress />}
      {/* The agent view is a single document: no section links to the human page. */}
      {knownRoute && (
        <NavBar sectionLinks={!isAgent} brandHref={isAgent ? "/?view=agent" : "/"} />
      )}
      {/* Reels: the same portfolio as a swipeable feed. Human view only. */}
      {showGame && (
        <Link to="/reels" className={`reels-pill${dim && !gameActive ? " reels-pill--dim" : ""}`}>
          <span className="reels-pill-dot" aria-hidden="true" />
          Reels
        </Link>
      )}
      {knownRoute && <RobotGame active={gameActive && showGame} />}
      {/* AgentView renders its own <main>, so only the human view gets one here. */}
      <ContentRoot id="content" tabIndex={-1}>
        <ErrorBoundary>
          <Suspense fallback={null}>
            {isAgent && knownRoute ? (
              <AgentView pathname={pathname} />
            ) : (
            <Routes>
              <Route
                path="/"
                element={
                  <>
                    <Intro />
                    <About />
                    <Experience />
                    <Projects />
                    <Education />
                    <Photography />
                    <Credits />
                  </>
                }
              />
              <Route path="/photography" element={<PhotographyGallery />} />
              <Route path="/certificate/:slug" element={<CertificateViewer />} />
              <Route path="/cert/:slug" element={<CertificateViewer />} />
              <Route path="/resume" element={<ResumeViewer />} />
              <Route path="/reels" element={<Reels />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            )}
          </Suspense>
        </ErrorBoundary>
      </ContentRoot>
      {knownRoute && <BackToTop />}
      {knownRoute && (
        <ViewModeToggle view={view} onChange={changeView} gameActive={gameActive} onGameChange={setGameActive} dim={dim} />
      )}
    </div>
  );
}

export default App;
