// The router's hooks (the components are in router.jsx).
import { createContext, useContext } from "react";

export const RouterContext = createContext(null);

/** { pathname, search } of the page on screen, plus `y`: where Back or Forward should scroll it. */
export const useLocation = () => useContext(RouterContext).location;
export const useNavigate = () => useContext(RouterContext).navigate;
/** Starts fetching a route's code, e.g. on hover. */
export const usePreload = () => useContext(RouterContext).preload;

/** True for a plain left click: anything else (new tab, download) is the browser's. */
export const isPlainClick = (e) =>
  !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
