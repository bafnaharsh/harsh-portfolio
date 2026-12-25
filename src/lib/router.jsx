// The site's router: seven fixed routes, links, and Back/Forward. It replaces
// react-router-dom, which was a sixth of the JavaScript every page downloaded.
//
// A route's code is fetched BEFORE the new page is rendered (`prepare`), so the
// old page stays on screen until the new one is ready and there is never a
// blank Suspense fallback. Links start that fetch on hover, focus or touch.
//
// Back and Forward return to where the visitor was on that page. The browser's
// own way is off: it tries while the page being left is still up, and it saves 0
// when a link in the open menu is followed (the menu pins the page).
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pageScrollY } from "../utils/instantScroll";
import { safeDecode } from "../utils/safeDecode";
import { afterPaint, skipFarSections } from "../utils/settle";
import { RouterContext, isPlainClick } from "./routing";

const parse = (url) => {
  const { pathname, search } = new URL(url, "http://x");
  return { pathname, search };
};
const readWindow = () => ({ pathname: window.location.pathname, search: window.location.search });

// Scroll positions by history entry. An entry is known by the key in its state;
// the ones the browser makes for #section links get theirs on arrival.
const places = new Map();
const newKey = () => Math.random().toString(36).slice(2);
const entryKey = () => {
  if (!window.history.state?.key) window.history.replaceState({ key: newKey() }, "");
  return window.history.state.key;
};

/**
 * `url` is only passed by the build-time pre-render; browsers read the address
 * bar. `prepare({ pathname, search })` returns a promise while that page's code
 * is still loading, or null when it can render right away.
 */
export function Router({ url, prepare = () => null, children }) {
  const [location, setLocation] = useState(() => (url ? parse(url) : readWindow()));
  // The history entry on screen, its page, how far down it is, and where the page
  // that is about to show should start (null: at its top, or its #section).
  const entry = useRef({ key: null, location, y: 0, next: null });

  // Render whatever the address bar says once its code is here.
  const sync = useCallback(
    function sync() {
      const next = readWindow();
      const pending = prepare(next);
      if (pending) {
        // Then look again: the visitor may have moved on to another page, whose
        // code is not here yet. If the chunk is gone (a tab left open across a
        // deploy) or the network failed, load the page from the server: the
        // address is already the new one.
        pending.then(sync, () => window.location.reload());
        return;
      }
      // Hash-only changes are the browser's own scrolling: nothing to render.
      const isNew = (from) => from.pathname !== next.pathname || from.search !== next.search;
      const { location: shown, next: y } = entry.current;
      if (isNew(shown) && y == null && !window.location.hash) skipFarSections();
      setLocation((prev) => (isNew(prev) ? { ...next, y } : prev));
    },
    [prepare]
  );

  useLayoutEffect(() => {
    window.history.scrollRestoration = "manual";
    const here = entry.current;
    here.key = entryKey();
    here.location = location;
    here.y = pageScrollY();
    const onScroll = () => {
      here.y = pageScrollY();
    };
    const onPopState = () => {
      places.set(here.key, here.y);
      const visited = Boolean(window.history.state?.key);
      here.key = entryKey();
      const y = places.get(here.key);
      const { pathname, search } = readWindow();
      if (pathname !== location.pathname || search !== location.search) {
        here.next = y; // unknown after a reload: App starts at the #section or top
        sync();
        return;
      }
      // Between #sections of this page. If the entry is new, a section link was
      // just clicked and the browser is scrolling there.
      if (!visited) return;
      const section = document.getElementById(safeDecode(window.location.hash.slice(1)));
      if (y == null && section) section.scrollIntoView();
      else window.scrollTo(0, y ?? 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPopState);
    };
  }, [location, sync]);

  const value = useMemo(() => {
    const navigate = (to) => {
      const next = new URL(to, window.location.href);
      const href = next.pathname + next.search + next.hash;
      const { pathname, search, hash } = window.location;
      const here = entry.current;
      places.set(here.key, here.y);
      here.key = newKey();
      here.next = null;
      // A link to the page you are on replaces the entry instead of stacking it.
      window.history[href === pathname + search + hash ? "replaceState" : "pushState"]({ key: here.key }, "", href);
      // Rendering a page can take a slow phone half a second: show the tap first.
      afterPaint(sync);
    };
    const preload = (to) => {
      prepare(parse(to))?.catch(() => {}); // the click then loads the page from the server
    };
    return { location, navigate, preload };
  }, [location, prepare, sync]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

// A touch screen gives no warning before a tap, as hovering does: there, a page's
// code (about 1 kB) is fetched once a link to it is on screen.
const noHover = () =>
  window.matchMedia?.("(hover: none)").matches && "IntersectionObserver" in window && !navigator.connection?.saveData;

/** A real <a href> that navigates without reloading the page. */
export function Link({ to, onClick, children, ...rest }) {
  const { navigate, preload } = useContext(RouterContext);
  const warm = () => preload(to);
  const ref = useRef(null);
  useEffect(() => {
    if (!noHover()) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      preload(to);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [to, preload]);
  return (
    <a
      {...rest}
      ref={ref}
      href={to}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
      onClick={(e) => {
        onClick?.(e);
        if (!isPlainClick(e)) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
