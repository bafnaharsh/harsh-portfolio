import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { isPlainClick, useLocation, useNavigate, usePreload } from "../lib/routing";
import { EmailRoundedIcon, LinkedInIcon, GitHubIcon, ClaudeIcon, ChatGPTIcon } from "./Icons";
import HoverPreview from "./HoverPreview";
import "../styles/NavBar.css";
import { portfolio } from "../data/portfolio";
import { askClaudeUrl, askChatGptUrl } from "../lib/askAi";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { scrollToInstantly } from "../utils/instantScroll";

const { profile, links } = portfolio;

// Display forms derived from the data — nothing here is hardcoded.
const emailAddress = links.email.replace(/^mailto:/i, "");
const prettyUrl = (url) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

// Thumbnails of the pages these links open — see scripts/generate-previews.mjs.
const githubShot = { src: "/previews/github.webp", width: 560, height: 350 };
const linkedinShot = { src: "/previews/linkedin.webp", width: 560, height: 350 };

const COLLAPSE_ID = "basic-navbar-nav";

// The icon links play a ~0.5s hover animation (NavBar.css); the preview card
// opens partway through it, so it is hover -> animation -> preview.
const ICON_PREVIEW_DELAY = 260;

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

// `sectionLinks` — the About/Experience/… anchors into the human page (the
// name in the corner is the way home). Turned off
// in the Agent view, where the markdown document is the whole page.
// `brandHref` — where the name in the corner goes ("/" or "/?view=agent").
const NavBar = ({ sectionLinks = true, brandHref = "/" }) => {
  const location = useLocation();
  const { pathname, search } = location;
  // The menu is open for one visit to a page: going Back to another closes it.
  const [openAt, setOpenAt] = useState(null);
  const expanded = openAt === location;
  const scrollPos = useRef(0);
  const togglerRef = useRef(null);
  const navigate = useNavigate();
  const preload = usePreload();
  const navRef = useRef(null);
  useFocusTrap(navRef, expanded);
  const collapseRef = useRef(null);
  const collapse = useCollapse(expanded, collapseRef);
  const close = () => setOpenAt(null);

  // Internal links stay plain <a href> (work without JS, in new tabs, etc.).
  // A "/#section" link on the page it points at is left to the browser, which
  // smooth-scrolls natively. From any other route the same anchor would reload
  // the whole SPA and then land at the top (the section does not exist yet
  // when the browser looks for it), so go through the router instead;
  // App scrolls to the hash once the page has rendered.
  const onInternalLinkClick = (e) => {
    if (!isPlainClick(e)) return;
    const url = new URL(e.currentTarget.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === pathname && url.search === search) {
      if (url.hash) return; // same page: native smooth hash scroll
      e.preventDefault(); // brand link on its own page: glide to the top
      window.scrollTo({ top: 0 });
      if (window.location.hash) window.history.replaceState(window.history.state, "", pathname + search);
      return;
    }
    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  };

  // A layout effect: closing the menu has to put the page back before the browser
  // follows the section link that was tapped.
  useLayoutEffect(() => {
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

  // Crossing into the desktop layout with the menu open (an iPad rotating, a
  // window being resized) would leave the page pinned with no toggle to close it.
  useEffect(() => {
    if (!expanded || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia("(min-width: 992px)");
    const onChange = () => {
      if (mq.matches) setOpenAt(null);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [expanded]);

  // Escape closes the open menu and hands focus back to the toggle.
  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      setOpenAt(null);
      togglerRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  return (
    <>
      {/* Under the open menu, over everything else: a tap beside it closes it. */}
      {expanded && <div className="navbar-backdrop" onClick={close} />}
      <nav ref={navRef} className={`navbar navbar-expand-lg fixed-top${expanded ? " navbar--open" : ""}`} aria-label="Primary">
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
            onClick={() => setOpenAt(expanded ? null : location)}
          >
            <span className="navbar-toggler-icon" />
          </button>
          <div id={COLLAPSE_ID} ref={collapseRef} className={collapse.className} style={collapse.style}>
            <div className="navbar-nav me-auto">
              {sectionLinks && (
                <>
                  <NavLink href="/#about" onClick={onInternalLinkClick} onSelect={close}>About</NavLink>
                  <NavLink href="/#experience" onClick={onInternalLinkClick} onSelect={close}>Work</NavLink>
                  <NavLink href="/#projects" onClick={onInternalLinkClick} onSelect={close}>Showcase</NavLink>
                  <NavLink href="/#education" onClick={onInternalLinkClick} onSelect={close}>Edu</NavLink>
                  <NavLink href="/#photography" onClick={onInternalLinkClick} onSelect={close}>Hobby</NavLink>
                  {/* The floating pill hides below 992px; this is its phone/tablet home. */}
                  <NavLink href="/reels" className="nav-link--reels-menu" onTouchStart={() => preload("/reels")} onClick={onInternalLinkClick} onSelect={close}>
                    doomscroll
                  </NavLink>
                </>
              )}
            </div>
            <div className="navbar-nav ms-auto">
              {/* Icon-only links: the icons are aria-hidden, so each link
                  needs an explicit accessible name for screen readers. */}
              <HoverPreview title="Email" detail={emailAddress} hint="opens your mail app" placement="bottom" openDelay={ICON_PREVIEW_DELAY}>
                <NavLink className="nav-icon nav-icon--mail" href={links.email} aria-label={`Email ${profile.name}`} onSelect={close}>
                  <EmailRoundedIcon fontSize={20} />
                </NavLink>
              </HoverPreview>
              <HoverPreview
                title="GitHub"
                openDelay={ICON_PREVIEW_DELAY}
                detail={prettyUrl(links.github)}
                hint="opens in a new tab"
                image={githubShot}
                chromeUrl={prettyUrl(links.github)}
                placement="bottom"
              >
                <NavLink
                  className="nav-icon nav-icon--github"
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
                openDelay={ICON_PREVIEW_DELAY}
                detail={prettyUrl(links.linkedin)}
                hint="opens in a new tab"
                image={linkedinShot}
                chromeUrl={prettyUrl(links.linkedin)}
                placement="bottom"
              >
                <NavLink
                  className="nav-icon nav-icon--linkedin"
                  href={links.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn profile (opens in new tab)"
                  onSelect={close}
                >
                  <LinkedInIcon fontSize={21} />
                </NavLink>
              </HoverPreview>
              <HoverPreview title="Ask Claude" detail={`about ${profile.name}`} hint="opens claude.ai in a new tab" placement="bottom" openDelay={ICON_PREVIEW_DELAY}>
                <NavLink
                  className="nav-icon nav-icon--spin"
                  href={askClaudeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Ask Claude about ${profile.name} (opens in new tab)`}
                  onSelect={close}
                >
                  <ClaudeIcon fontSize={19} />
                </NavLink>
              </HoverPreview>
              <HoverPreview title="Ask ChatGPT" detail={`about ${profile.name}`} hint="opens chatgpt.com in a new tab" placement="bottom" openDelay={ICON_PREVIEW_DELAY}>
                <NavLink
                  className="nav-icon nav-icon--spin"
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
    </>
  );
};

export default NavBar;
