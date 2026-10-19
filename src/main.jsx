import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { BrowserRouter } from "react-router-dom";
import { prerenderPathFor } from "./lib/prerender";
import { installGlow } from "./lib/glow";
import "./styles/Glow.css";

const container = document.getElementById("root");

installGlow();

const app = (
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

// Hydration mismatches are recoverable in React 19 (it re-renders the
// affected subtree on the client) and are otherwise reported silently;
// surface them so they show up in the console and in scripts/verify.mjs.
const options = {
  onRecoverableError(error, info) {
    console.error("React recoverable error:", error, info?.componentStack ?? "");
  },
};

// The build writes each pre-rendered page's route into #root's
// data-prerendered (scripts/prerender.mjs). Hydrate only when that markup is
// what this URL renders: same page, and not the ?view=agent document.
// Anything else (the agent view, a host falling back to the homepage HTML
// for some other path, the dev server's empty #root) starts from scratch.
const { pathname, search } = window.location;
const isAgent = new URLSearchParams(search).get("view") === "agent";
const prerendered = container.dataset.prerendered;

if (prerendered && container.firstChild && !isAgent && prerenderPathFor(pathname) === prerendered) {
  ReactDOM.hydrateRoot(container, app, options);
} else {
  container.replaceChildren();
  delete container.dataset.prerendered;
  document.documentElement.classList.remove("agent-boot");
  ReactDOM.createRoot(container, options).render(app);
}
