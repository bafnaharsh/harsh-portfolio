import { useCallback } from "react";
import { useLocation, useNavigate } from "../lib/routing";

// Human / Agent view state. Lives entirely in the URL (`?view=agent`) so it is
// linkable, refreshable, back-button-correct and shareable. Human is always
// the default: a visitor is never moved into agent mode automatically.
export const VIEW_AGENT = "agent";
export const VIEW_HUMAN = "human";

export function useViewMode() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const view = new URLSearchParams(search).get("view") === VIEW_AGENT ? VIEW_AGENT : VIEW_HUMAN;

  const setView = useCallback(
    (next) => {
      const params = new URLSearchParams(search);
      if (next === VIEW_AGENT) params.set("view", VIEW_AGENT);
      else params.delete("view");
      const query = params.toString();
      // A new history entry, so the browser Back button undoes a mode switch.
      navigate(pathname + (query ? `?${query}` : ""));
    },
    [pathname, search, navigate]
  );

  return { view, setView, isAgent: view === VIEW_AGENT };
}
