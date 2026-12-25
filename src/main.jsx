import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { Router } from "./lib/router";
import { matchPage, preparePage } from "./pages";
import { prerenderPathFor } from "./lib/prerender";
import { installGlow } from "./lib/glow";
import { settleWhenIdle } from "./utils/settle";
import "./styles/Glow.css";
import "./styles/Print.css"; // last: it overrides the screen rules

const container = document.getElementById("root");

installGlow();

const app = (
  <Router prepare={preparePage}>
    <App />
  </Router>
);

// The build writes each pre-rendered page's route into #root's
// data-prerendered (scripts/prerender.mjs). Hydrate only when that markup is
// what this URL renders: same page, and not the ?view=agent document.
// Anything else (the agent view, a phone sent from "/" to /reels by index.html,
// a host falling back to the homepage HTML for some other path, the dev
// server's empty #root) starts from scratch.
const start = () => {
  const { pathname, search } = window.location;
  const prerendered = container.dataset.prerendered;
  const isAgent = new URLSearchParams(search).get("view") === "agent";

  if (prerendered && container.firstChild && !isAgent && prerenderPathFor(pathname) === prerendered) {
    hydrateRoot(container, app);
  } else {
    container.textContent = "";
    delete container.dataset.prerendered;
    document.documentElement.classList.remove("agent-boot", "phone-boot");
    createRoot(container).render(app);
  }
};

// The page's own chunk is already on its way (a modulepreload in its HTML).
// Waiting for it means the whole page hydrates in one pass. If it cannot be
// fetched or started, the pre-rendered page is shown as it is: readable, with
// working links. index.html does the same if this file itself cannot be fetched.
// (A phone that opened "/" has only the first reel; /reels itself has them all.)
const showPrerendered = () => {
  const { classList } = document.documentElement;
  if (classList.contains("phone-boot")) window.location.reload();
  classList.remove("agent-boot");
  // Nothing here follows Back and Forward: have the server answer them.
  const page = () => window.location.pathname + window.location.search;
  const shown = page();
  window.addEventListener("popstate", () => {
    if (page() !== shown) window.location.reload();
  });
};
matchPage(window.location).page.load().then(start).catch(showPrerendered).then(() => {
  // First paint and hydration are done: lay out the rest of the page.
  settleWhenIdle();
});
