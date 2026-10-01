import { useSyncExternalStore } from "react";

// false while rendering on the server (the build-time pre-render) and during
// the browser's hydration pass, true on every render after that - and from
// the very first render when the page was not pre-rendered (createRoot).
// Lets a component show markup that only makes sense in a live browser
// without the hydrated tree ever differing from the server HTML: React
// renders the server snapshot while hydrating, then re-renders.
const subscribe = () => () => {};
const getClient = () => true;
const getServer = () => false;

export const useHydrated = () => useSyncExternalStore(subscribe, getClient, getServer);
