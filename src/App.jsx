import React, { createElement, useLayoutEffect } from "react";
import NavBar from "./components/NavBar";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollProgress from "./components/ScrollProgress";
import BackToTop from "./components/BackToTop";
import ViewModeToggle from "./components/ViewModeToggle";
import ReelsPill from "./components/ReelsPill";
import { useViewMode } from "./hooks/useViewMode";
import { useRouteMeta } from "./hooks/useRouteMeta";
import { useLocation } from "./lib/routing";
import { matchPage } from "./pages";
import { scrollToInstantly, withInstantScroll } from "./utils/instantScroll";
import { safeDecode } from "./utils/safeDecode";
import "./App.css";
import "./styles/Global.css";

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
  const location = useLocation();
  const { pathname } = location;
  const { view, setView } = useViewMode();
  const { page, known, isAgent, slug } = matchPage(location);
  // The floating Reels pill lives on the homepage only (the other pages have
  // their own back button and heading where it would sit) and only at desktop
  // widths; phones and tablets reach Reels from the menu instead.
  const showReelsPill = pathname === "/" && !isAgent;

  // AgentView renders its own <main>, so only the human view gets one here.
  const ContentRoot = isAgent ? "div" : "main";

  useRouteMeta(pathname);

  // Back and Forward return to where the visitor was. Any other route change (or
  // first load, or switch of view) starts at the top - instantly, since the
  // smooth root would otherwise animate the new page up from the old offset.
  // If the URL carries a #section (deep link, certificate "back" link, nav
  // link from another route) land on it instead, and once more if the web font
  // swapping in moved it (unless the visitor has already scrolled away).
  // A layout effect, so the new page is never painted at the old offset first.
  useLayoutEffect(() => {
    const id = safeDecode(window.location.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    const keepPlace = firstLoad && scrolledBeforeHydration();
    // The link that was followed went away with its page: keyboard and screen
    // reader users carry on from the new content, not from the top of the tab.
    if (!firstLoad && document.activeElement === document.body) {
      document.getElementById("content").focus({ preventScroll: true });
    }
    firstLoad = false;
    // (Not on /reels: the feed scrolls inside itself, and its #reel says where.)
    if (location.y != null && known) {
      scrollToInstantly(location.y);
      return undefined;
    }
    if (!target) {
      if (!keepPlace) scrollToInstantly(0);
      return undefined;
    }

    let landedAt = -1;
    let visitorScrolled = false;
    const snap = () => {
      withInstantScroll(() => target.scrollIntoView({ block: "start" }));
      landedAt = window.scrollY;
    };
    // The browser's own scroll anchoring also moves scrollY when the font swaps
    // in above the target, so a visitor scrolling is told apart by their input,
    // not by the offset alone.
    const INPUT = ["wheel", "touchmove", "keydown", "pointerdown"];
    const onInput = () => {
      visitorScrolled = true;
    };
    let active = true;
    const realign = () => {
      if (active && (!visitorScrolled || Math.abs(window.scrollY - landedAt) < 2)) snap();
    };
    const fonts = document.fonts;
    snap();
    INPUT.forEach((type) => window.addEventListener(type, onInput, { capture: true, passive: true }));
    fonts?.ready.then(realign);
    fonts?.addEventListener?.("loadingdone", realign);
    return () => {
      active = false;
      fonts?.removeEventListener?.("loadingdone", realign);
      INPUT.forEach((type) => window.removeEventListener(type, onInput, { capture: true }));
    };
  }, [location, known]);

  return (
    <div className="App">
      <a className="skip-link" href="#content">Skip to content</a>
      {known && <ScrollProgress />}
      {/* The agent view is a single document: no section links to the human page. */}
      {known && <NavBar sectionLinks={!isAgent} brandHref={isAgent ? "/?view=agent" : "/"} />}
      {/* Reels: the same portfolio as a swipeable feed. Human view only. */}
      {showReelsPill && <ReelsPill />}
      <ContentRoot id="content" tabIndex={-1}>
        <ErrorBoundary>
          {/* The router only commits a location once its page's code is here. */}
          {createElement(page.get(), { pathname, slug })}
        </ErrorBoundary>
      </ContentRoot>
      {known && <BackToTop />}
      {known && <ViewModeToggle view={view} onChange={setView} />}
    </div>
  );
}

export default App;
