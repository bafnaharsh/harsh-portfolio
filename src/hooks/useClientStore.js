import { useLayoutEffect, useState } from "react";

/**
 * Browser-only state (viewport size, media queries, storage) that the
 * pre-rendered HTML cannot know. The first render uses `getServer()`, exactly
 * what the build rendered, so hydration always matches; the real value is read
 * in a layout effect, before the browser paints, and followed from then on.
 *
 * Same contract as React's useSyncExternalStore with a server snapshot, which
 * Preact's version ignores. All three functions must be stable (module scope).
 */
export function useClientStore(subscribe, getClient, getServer) {
  const [value, setValue] = useState(() => getServer());
  useLayoutEffect(() => {
    const sync = () => setValue(() => getClient());
    sync();
    return subscribe(sync);
  }, [subscribe, getClient]);
  return value;
}
