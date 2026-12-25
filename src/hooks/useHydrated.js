import { useClientStore } from "./useClientStore";

// false in the build-time pre-render and in a component's first render, true
// before the browser paints it. Lets a component show markup that only makes
// sense in a live browser without the hydrated tree ever differing from the
// server HTML.
const subscribe = () => () => {};
const getClient = () => true;
const getServer = () => false;

export const useHydrated = () => useClientStore(subscribe, getClient, getServer);
