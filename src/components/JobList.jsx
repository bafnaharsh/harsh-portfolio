import React, { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import PropTypes from "prop-types";
import FadeInSection from "./FadeInSection";
import PdfViewerModal from "./PdfViewerModal";
import { getCertificateBySlug } from "../data/certificates";
import { portfolio } from "../data/portfolio";

// View model derived from the single source of truth, keyed by company the
// way the tabs were originally built.
const experienceItems = Object.fromEntries(
  portfolio.experience.map((job) => [
    job.company,
    {
      jobTitle: `${job.role} @`,
      duration: `${job.start} - ${job.end}`,
      desc: job.bullets,
      certificateSlug: job.certificateSlug,
    },
  ])
);
const companies = Object.keys(experienceItems);

// Below 900px the company rail turns into a horizontal, scrollable row above
// the panel (the breakpoint MUI's `down("md")` used before this was a plain
// tablist). Read synchronously, so the first paint already has the right layout.
// The pre-rendered HTML (and the hydration pass) cannot know the viewport:
// there it is null, rendered as data-layout="auto", which Experience.css lays
// out with the same breakpoint as a media query until React re-renders with
// the real value right after hydrating.
const MOBILE_QUERY = "(max-width: 899.95px)";
const subscribeMobile = (onChange) => {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};
const getMobile = () => window.matchMedia(MOBILE_QUERY).matches;
const getMobileServer = () => null;

function TabPanel(props) {
  const { children, value, index, isMobile } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={isMobile ? `full-width-tabpanel-${index}` : `vertical-tabpanel-${index}`}
      aria-labelledby={isMobile ? `full-width-tab-${index}` : `vertical-tab-${index}`}
    >
      {value === index && (
        <div className="joblist-panel-body">
          <div className="joblist-panel-content">{children}</div>
        </div>
      )}
    </div>
  );
}

TabPanel.propTypes = {
  children: PropTypes.node,
  index: PropTypes.any.isRequired,
  value: PropTypes.any.isRequired,
  isMobile: PropTypes.bool,
};

function a11yProps(index, isMobile) {
  if (isMobile) {
    return {
      id: "full-width-tab-" + index,
      "aria-controls": "full-width-tabpanel-" + index,
    };
  }
  return {
    id: "vertical-tab-" + index,
    "aria-controls": "vertical-tabpanel-" + index,
  };
}

// Material-style press ripple: a circle grows from the pointer and fades out
// on release. Spans are added straight to the tab's (React-childless) ripple
// layer and remove themselves.
const RIPPLE_MS = 550;
function startRipple(event) {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const button = event.currentTarget;
  const layer = button.querySelector(".joblist-ripple-layer");
  if (!layer) return;
  const rect = button.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const sizeX = Math.max(Math.abs(button.clientWidth - x), x) * 2 + 2;
  const sizeY = Math.max(Math.abs(button.clientHeight - y), y) * 2 + 2;
  const size = Math.sqrt(sizeX ** 2 + sizeY ** 2);
  const ripple = document.createElement("span");
  ripple.className = "joblist-ripple";
  Object.assign(ripple.style, {
    width: `${size}px`,
    height: `${size}px`,
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
  });
  const child = document.createElement("span");
  child.className = "joblist-ripple-child";
  ripple.appendChild(child);
  layer.appendChild(ripple);
  const release = () => {
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    button.removeEventListener("pointerleave", release);
    child.classList.add("joblist-ripple-child--leaving");
    setTimeout(() => ripple.remove(), RIPPLE_MS);
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
}

const JobList = () => {
  const [value, setValue] = useState(0);
  const [activeCertificate, setActiveCertificate] = useState(null);
  const isMobile = useSyncExternalStore(subscribeMobile, getMobile, getMobileServer);
  const layout = isMobile === null ? "auto" : isMobile ? "mobile" : "desktop";
  const scrollerRef = useRef(null);
  const tabRefs = useRef([]);
  const [indicator, setIndicator] = useState(null);

  // Keep the accent bar on the selected tab: top/height in the vertical rail,
  // left/width in the horizontal row. Re-measured whenever a tab changes size
  // (web fonts swapping in, viewport changes). Not placed during the
  // hydration pass (layout still "auto"); the re-render right after does it.
  const placeIndicator = useCallback(() => {
    const tab = tabRefs.current[value];
    if (!tab || isMobile === null) return;
    setIndicator(
      isMobile
        ? { left: tab.offsetLeft, width: tab.offsetWidth }
        : { top: tab.offsetTop, height: tab.offsetHeight }
    );
  }, [value, isMobile]);

  useLayoutEffect(() => {
    placeIndicator();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(placeIndicator);
    tabRefs.current.forEach((tab) => tab && ro.observe(tab));
    return () => ro.disconnect();
  }, [placeIndicator]);

  // In the horizontal row, scroll the selected tab into view (without moving
  // the page) when it changes.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const tab = tabRefs.current[value];
    if (!isMobile || !scroller || !tab) return;
    const start = tab.offsetLeft;
    const end = start + tab.offsetWidth;
    if (start < scroller.scrollLeft) scroller.scrollLeft = start;
    else if (end > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = end - scroller.clientWidth;
  }, [value, isMobile]);

  // Roving focus: arrows move between tabs (wrapping), Home/End jump to the
  // ends; Enter/Space or a click selects, as before.
  const onKeyDown = (event) => {
    const current = tabRefs.current.indexOf(document.activeElement);
    if (current === -1) return;
    const last = companies.length - 1;
    let next;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        next = current === last ? 0 : current + 1;
        break;
      case "ArrowUp":
      case "ArrowLeft":
        next = current === 0 ? last : current - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="joblist" data-layout={layout}>
      {/* `joblist-tabs` + `data-layout` let Experience.css style the rail off
          the same breakpoint this component uses for its orientation. */}
      <div className="joblist-tabs" data-layout={layout}>
        <div className="joblist-tabs-scroller" ref={scrollerRef}>
          <div
            className="joblist-tabs-list"
            role="tablist"
            aria-orientation={isMobile ? "horizontal" : "vertical"}
            onKeyDown={onKeyDown}
          >
            {companies.map((key, i) => (
              <button
                key={i}
                ref={(node) => {
                  tabRefs.current[i] = node;
                }}
                type="button"
                role="tab"
                className={`joblist-tab${value === i ? " joblist-tab--selected" : ""}`}
                aria-selected={value === i}
                tabIndex={value === i ? 0 : -1}
                onClick={() => setValue(i)}
                onPointerDown={startRipple}
                {...a11yProps(i, isMobile)}
              >
                {key}
                <span className="joblist-ripple-layer" />
              </button>
            ))}
          </div>
          <span className="joblist-tabs-indicator" style={indicator ?? undefined} />
        </div>
      </div>
      <div className="joblist-panels">
        {companies.map((key, i) => (
          <TabPanel key={i} value={value} index={i} isMobile={isMobile}>
            <span className="joblist-job-title">
              {experienceItems[key]["jobTitle"] + " "}
            </span>
            <span className="joblist-job-company">{key}</span>
            <div className="joblist-duration-row">
              <div className="joblist-duration">{experienceItems[key]["duration"]}</div>
            </div>
            <ul className="job-description">
              {experienceItems[key]["desc"].map((descItem, descIndex) => (
                <FadeInSection as="li" key={descIndex} delay={(descIndex + 1) * 100 + "ms"}>
                  {descItem}
                </FadeInSection>
              ))}
            </ul>
            {experienceItems[key].certificateSlug &&
              getCertificateBySlug(experienceItems[key].certificateSlug) && (
                <button
                  type="button"
                  className="joblist-cert-button"
                  onClick={() =>
                    setActiveCertificate(getCertificateBySlug(experienceItems[key].certificateSlug))
                  }
                >
                  View internship certificate
                </button>
              )}
          </TabPanel>
        ))}
      </div>
      {activeCertificate && (
        <PdfViewerModal
          title={`${activeCertificate.title} — ${activeCertificate.issuer}`}
          src={`${activeCertificate.file}#view=FitH`}
          shareUrl={`${window.location.origin}/certificate/${activeCertificate.slug}`}
          onClose={() => setActiveCertificate(null)}
        />
      )}
    </div>
  );
};

export default JobList;
