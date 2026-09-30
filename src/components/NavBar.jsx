import React, { useState, useEffect, useRef } from "react";
import { Container, Nav, Navbar } from "react-bootstrap";
import { useLocation, useNavigate } from "react-router-dom";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import GitHubIcon from "@mui/icons-material/GitHub";
import HoverPreview from "./HoverPreview";
import "../styles/NavBar.css";
import { portfolio } from "../data/portfolio";
import { scrollToInstantly } from "../utils/instantScroll";

const { profile, links } = portfolio;

// Display forms derived from the data — nothing here is hardcoded.
const emailAddress = links.email.replace(/^mailto:/i, "");
const prettyUrl = (url) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

// Thumbnails of the pages these links open — see scripts/generate-previews.mjs.
const githubShot = { src: "/previews/github.webp", width: 560, height: 350 };
const linkedinShot = { src: "/previews/linkedin.webp", width: 560, height: 350 };

// `sectionLinks` — the Home/About/… anchors into the human page. Turned off
// in the Agent view, where the markdown document is the whole page.
// `brandHref` — where the name in the corner goes ("/" or "/?view=agent").
const NavBar = ({ sectionLinks = true, brandHref = "/" }) => {
  const [expanded, setExpanded] = useState(false);
  const scrollPos = useRef(0);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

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
        // Instant: under Bootstrap's smooth root this used to animate from 0
        // back to where the visitor was every time the menu closed.
        scrollToInstantly(parseInt(scrollY || "0") * -1);
      }
    }
  }, [expanded]);

  return (
    <Navbar
      fixed="top"
      expand="lg"
      className="navbar"
      data-bs-theme="dark"
      expanded={expanded}
      onToggle={(isExpanded) => setExpanded(isExpanded)}
    >
            <Container>
        <Navbar.Brand href={brandHref} onClick={onInternalLinkClick}>{profile.name}</Navbar.Brand>
        <Navbar.Toggle aria-controls="basic-navbar-nav" />
        <Navbar.Collapse id="basic-navbar-nav">
          <Nav className="me-auto" onSelect={() => setExpanded(false)}>
            {sectionLinks && (
              <>
                <Nav.Link href="/#intro" onClick={onInternalLinkClick}>Home</Nav.Link>
                <Nav.Link href="/#about" onClick={onInternalLinkClick}>About</Nav.Link>
                <Nav.Link href="/#experience" onClick={onInternalLinkClick}>Experience</Nav.Link>
                <Nav.Link href="/#projects" onClick={onInternalLinkClick}>Software & Certifications</Nav.Link>
                <Nav.Link href="/#education" onClick={onInternalLinkClick}>Education</Nav.Link>
                <Nav.Link href="/#photography" onClick={onInternalLinkClick}>Photography</Nav.Link>
              </>
            )}
          </Nav>
          <Nav className="ms-auto" onSelect={() => setExpanded(false)}>
            {/* Icon-only links: the MUI icons are aria-hidden, so each link
                needs an explicit accessible name for screen readers. */}
            <HoverPreview title="Email" detail={emailAddress} hint="opens your mail app" placement="bottom">
              <Nav.Link href={links.email} aria-label={`Email ${profile.name}`}>
                <EmailRoundedIcon style={{ fontSize: 20 }} />
              </Nav.Link>
            </HoverPreview>
            <HoverPreview
              title="GitHub"
              detail={prettyUrl(links.github)}
              hint="opens in a new tab"
              image={githubShot}
              chromeUrl={prettyUrl(links.github)}
              placement="bottom"
            >
              <Nav.Link
                href={links.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub profile (opens in new tab)"
              >
                <GitHubIcon style={{ fontSize: 19 }} />
              </Nav.Link>
            </HoverPreview>
            <HoverPreview
              title="LinkedIn"
              detail={prettyUrl(links.linkedin)}
              hint="opens in a new tab"
              image={linkedinShot}
              chromeUrl={prettyUrl(links.linkedin)}
              placement="bottom"
            >
              <Nav.Link
                href={links.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn profile (opens in new tab)"
              >
                <LinkedInIcon style={{ fontSize: 21 }} />
              </Nav.Link>
            </HoverPreview>
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
};

export default NavBar;
