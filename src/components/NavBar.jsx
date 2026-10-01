import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { EmailRoundedIcon, LinkedInIcon, GitHubIcon, ClaudeIcon, ChatGPTIcon } from "./Icons";
import HoverPreview from "./HoverPreview";
import "../styles/NavBar.css";
import { portfolio, SITE_URL } from "../data/portfolio";
import { scrollToInstantly } from "../utils/instantScroll";

const { profile, links } = portfolio;

// Display forms derived from the data — nothing here is hardcoded.
const emailAddress = links.email.replace(/^mailto:/i, "");
const prettyUrl = (url) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

// Thumbnails of the pages these links open — see scripts/generate-previews.mjs.
// "Ask an AI about me": claude.ai/new?q= and chatgpt.com/?q= open a new chat
// with this prompt filled in. It points the assistant at the site and at
// /llms.txt, the plain-text version written for AI agents.
const currentJob = portfolio.experience[0];
const askAiPrompt =
  `Tell me about ${profile.name}, ${profile.role} at ${currentJob.company} in ${profile.location}. ` +
  `Read the portfolio at ${links.site} (an AI-readable version is at ${SITE_URL}/llms.txt) and summarize ` +
  `${profile.name}'s background, the projects shipped, and what makes ${profile.name} a strong machine learning engineering hire.`;
const askClaudeUrl = `https://claude.ai/new?q=${encodeURIComponent(askAiPrompt)}`;
const askChatGptUrl = `https://chatgpt.com/?q=${encodeURIComponent(askAiPrompt)}`;

const githubShot = { src: "/previews/github.webp", width: 560, height: 350 };
const linkedinShot = { src: "/previews/linkedin.webp", width: 560, height: 350 };

const COLLAPSE_ID = "basic-navbar-nav";

// A menu link. `onSelect` runs after the link's own onClick (even when that
// handler called preventDefault), which is how the collapsed mobile menu
// closes whichever link was chosen. A real component (not a bare <a>) so
// HoverPreview can re-create it with its hover handlers added.
const NavLink = ({ onClick, onSelect, className, ...rest }) => (
  <a
    {...rest}
    className={className ? `nav-link ${className}` : "nav-link"}
    onClick={(e) => {
      onClick?.(e);
      onSelect?.(e);
    }}
  />
);

// Height-animated collapse for the mobile menu (below the lg breakpoint):
// "collapse" (closed) → "collapsing" (0 ↔ content height, 350ms) →
// "collapse show" (open). At lg and up NavBar.css always shows the links.
function useCollapse(expanded, ref) {
  const [phase, setPhase] = useState(expanded ? "open" : "closed");
  const [height, setHeight] = useState();
  const first = useRef(true);

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const el = ref.current;
    if (!el) return undefined;
    let timer = 0;
    let frame = 0;
    const done = () => {
      clearTimeout(timer);
      setHeight(undefined);
      setPhase(expanded ? "open" : "closed");
    };
    const onEnd = (e) => {
      if (e.target === el && e.propertyName === "height") done();
    };
    // Start from the current height (0 when opening from closed, the content
    // height when closing an open menu), then animate to the target.
    const from = expanded ? 0 : el.getBoundingClientRect().height;
    setPhase("collapsing");
    setHeight(from);
    frame = requestAnimationFrame(() => {
      void el.offsetHeight; // commit the start height before changing it
      setHeight(expanded ? el.scrollHeight : 0);
      const dur = parseFloat(getComputedStyle(el).transitionDuration) || 0;
      timer = setTimeout(done, dur * 1000 + 50);
    });
    el.addEventListener("transitionend", onEnd);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      el.removeEventListener("transitionend", onEnd);
    };
  }, [expanded, ref]);

  const className =
    phase === "collapsing" ? "navbar-collapse collapsing" : `navbar-collapse collapse${phase === "open" ? " show" : ""}`;
  return { className, style: height === undefined ? undefined : { height } };
}

// `sectionLinks` — the Home/About/… anchors into the human page. Turned off
// in the Agent view, where the markdown document is the whole page.
// `brandHref` — where the name in the corner goes ("/" or "/?view=agent").
const NavBar = ({ sectionLinks = true, brandHref = "/" }) => {
  const [expanded, setExpanded] = useState(false);
  const scrollPos = useRef(0);
  const togglerRef = useRef(null);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const collapseRef = useRef(null);
  const collapse = useCollapse(expanded, collapseRef);
  const close = () => setExpanded(false);

  // Internal links stay plain <a href> (work without JS, in new tabs, etc.).
  // A "/#section" link on the page it points at is left to the browser, which
  // smooth-scrolls natively. From any other route the same anchor would reload
  // the whole SPA and then land at the top (the section does not exist yet
  // when the browser looks for it), so route it through react-router instead;
  // App scrolls to the hash once the page has rendered.
  const onInternalLinkClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(e.currentTarget.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === pathname && url.search === search) {
      if (url.hash) return; // same page: native smooth hash scroll
      e.preventDefault(); // brand link on its own page: glide to the top
      window.scrollTo({ top: 0 });
      return;
    }
    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  };

  useEffect(() => {
    if (expanded) {
      scrollPos.current = window.scrollY;
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollPos.current}px`;
      document.body.style.width = "100%";
    } else {
      const scrollY = document.body.style.top;
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      if (scrollY) {
        // Instant: under the smooth root this would otherwise animate from 0
        // back to where the visitor was every time the menu closed.
        scrollToInstantly(parseInt(scrollY || "0") * -1);
      }
    }
  }, [expanded]);

  // Escape closes the open menu and hands focus back to the toggle.
  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      setExpanded(false);
      togglerRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  return (
    <nav className="navbar navbar-expand-lg fixed-top">
      <div className="container">
        <a className="navbar-brand" href={brandHref} onClick={onInternalLinkClick}>
          {profile.name}
        </a>
        <button
          ref={togglerRef}
          type="button"
          className={`navbar-toggler${expanded ? "" : " collapsed"}`}
          aria-label="Toggle navigation"
          aria-controls={COLLAPSE_ID}
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          <span className="navbar-toggler-icon" />
        </button>
        <div id={COLLAPSE_ID} ref={collapseRef} className={collapse.className} style={collapse.style}>
          <div className="navbar-nav me-auto">
            {sectionLinks && (
              <>
                <NavLink href="/#intro" onClick={onInternalLinkClick} onSelect={close}>Home</NavLink>
                <NavLink href="/#about" onClick={onInternalLinkClick} onSelect={close}>About</NavLink>
                <NavLink href="/#experience" onClick={onInternalLinkClick} onSelect={close}>Experience</NavLink>
                <NavLink href="/#projects" onClick={onInternalLinkClick} onSelect={close}>Software & Certifications</NavLink>
                <NavLink href="/#education" onClick={onInternalLinkClick} onSelect={close}>Education</NavLink>
                <NavLink href="/#photography" onClick={onInternalLinkClick} onSelect={close}>Photography</NavLink>
              </>
            )}
          </div>
          <div className="navbar-nav ms-auto">
            {/* Icon-only links: the icons are aria-hidden, so each link
                needs an explicit accessible name for screen readers. */}
            <HoverPreview title="Email" detail={emailAddress} hint="opens your mail app" placement="bottom">
              <NavLink href={links.email} aria-label={`Email ${profile.name}`} onSelect={close}>
                <EmailRoundedIcon fontSize={20} />
              </NavLink>
            </HoverPreview>
            <HoverPreview
              title="GitHub"
              detail={prettyUrl(links.github)}
              hint="opens in a new tab"
              image={githubShot}
              chromeUrl={prettyUrl(links.github)}
              placement="bottom"
            >
              <NavLink
                href={links.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub profile (opens in new tab)"
                onSelect={close}
              >
                <GitHubIcon fontSize={19} />
              </NavLink>
            </HoverPreview>
            <HoverPreview
              title="LinkedIn"
              detail={prettyUrl(links.linkedin)}
              hint="opens in a new tab"
              image={linkedinShot}
              chromeUrl={prettyUrl(links.linkedin)}
              placement="bottom"
            >
              <NavLink
                href={links.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn profile (opens in new tab)"
                onSelect={close}
              >
                <LinkedInIcon fontSize={21} />
              </NavLink>
            </HoverPreview>
            <HoverPreview title="Ask Claude" detail={`about ${profile.name}`} hint="opens claude.ai in a new tab" placement="bottom">
              <NavLink
                href={askClaudeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ask Claude about ${profile.name} (opens in new tab)`}
                onSelect={close}
              >
                <ClaudeIcon fontSize={19} />
              </NavLink>
            </HoverPreview>
            <HoverPreview title="Ask ChatGPT" detail={`about ${profile.name}`} hint="opens chatgpt.com in a new tab" placement="bottom">
              <NavLink
                href={askChatGptUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ask ChatGPT about ${profile.name} (opens in new tab)`}
                onSelect={close}
              >
                <ChatGPTIcon fontSize={19} />
              </NavLink>
            </HoverPreview>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
