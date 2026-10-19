import React, { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "../styles/Projects.css";
import "../styles/Certificates.css";
import { StorageRoundedIcon, TravelExploreRoundedIcon, MarkEmailReadRoundedIcon, CrisisAlertRoundedIcon, ShowChartRoundedIcon, ArrowBackIosNewRoundedIcon, ArrowForwardIosRoundedIcon, NorthEastRoundedIcon } from "./Icons";
import FadeInSection from "./FadeInSection";
import PdfViewerModal from "./PdfViewerModal";
import { certificates } from "../data/certificates";
import { portfolio } from "../data/portfolio";

// UI-only decoration per project; the data lives in portfolio.js.
const PROJECT_ICONS = {
  "rca-segmentation-nl2sql-bot": StorageRoundedIcon,
  "ai-search-recommendation-engine": TravelExploreRoundedIcon,
  "ai-email-campaign-generator": MarkEmailReadRoundedIcon,
  "lead-hotspot-detection": CrisisAlertRoundedIcon,
  "real-time-market-visualization": ShowChartRoundedIcon,
};

const projects = portfolio.projects.map((project) => ({
  title: project.title,
  company: project.company,
  desc: project.summary,
  techStack: project.stack.join(", "),
  icon: PROJECT_ICONS[project.slug] ?? StorageRoundedIcon,
}));

// Largest number of cards that can ever be shown side by side. Arrows are
// only rendered when there are more projects than this.
const MAX_VISIBLE = 3;

// How many cards fit the current viewport. Kept in sync with the CSS
// breakpoints in Projects.css. The build-time pre-render (and the hydration
// pass) cannot know the viewport: there it is 0 ("not measured"), the
// carousel logic assumes the widest layout and the track width is left to
// Projects.css's media queries. React re-renders with the real count right
// after hydrating, so the markup never mismatches.
const getVisibleCount = () => {
  if (window.matchMedia("(max-width: 768px)").matches) return 1;
  if (window.matchMedia("(max-width: 1080px)").matches) return 2;
  return MAX_VISIBLE;
};
const getVisibleCountServer = () => 0;
const subscribeVisibleCount = (onChange) => {
  const mqlWide = window.matchMedia("(max-width: 1080px)");
  const mqlNarrow = window.matchMedia("(max-width: 768px)");
  mqlWide.addEventListener("change", onChange);
  mqlNarrow.addEventListener("change", onChange);
  return () => {
    mqlWide.removeEventListener("change", onChange);
    mqlNarrow.removeEventListener("change", onChange);
  };
};
const useVisibleCount = () =>
  useSyncExternalStore(subscribeVisibleCount, getVisibleCount, getVisibleCountServer);

const Projects = () => {
  const measuredCount = useVisibleCount();
  const visibleCount = measuredCount || MAX_VISIBLE;
  const [index, setIndex] = useState(0);
  const [activeCert, setActiveCert] = useState(null);
  const canSlide = projects.length > visibleCount;
  // At <=768px (visibleCount 1) Projects.css stacks every card, so all of them
  // are on screen; only the sliding layout has off-screen cards.
  const stacked = visibleCount === 1;

  // Furthest the first visible card can go without revealing empty space.
  const maxIndex = Math.max(0, projects.length - visibleCount);

    // Clamp at render time so a viewport resize can never leave us showing
  // empty space at the end of the track. `index` itself is only ever changed
  // by move()/goTo(), which already clamp to [0, maxIndex].
  const clampedIndex = Math.min(index, maxIndex);

  // Total number of "pages" (dots) available for the current viewport.
  const pageCount = maxIndex + 1;

  const goTo = useCallback(
    (target) => setIndex(Math.max(0, Math.min(maxIndex, target))),
    [maxIndex]
  );

  // Step by `direction` cards. Wraps around the ends so the arrows always do
  // something, which feels more alive than a hard disabled stop.
  const move = useCallback(
    (direction) => {
      setIndex((current) => {
        const next = current + direction;
        if (next < 0) return maxIndex;
        if (next > maxIndex) return 0;
        return next;
      });
    },
    [maxIndex]
  );

  // Slide percentage is expressed in track units (100% of the track), so each
  // step moves exactly one card width regardless of visibleCount.
  const slideStyle = useMemo(
    () => ({ transform: `translateX(-${clampedIndex * (100 / visibleCount)}%)` }),
    [clampedIndex, visibleCount]
  );

  // ----- Keyboard navigation (when the carousel region is focused) ---------
  const onKeyDown = (event) => {
    if (!canSlide) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
  };

  // ----- Touch / pointer swipe support ------------------------------------
  const dragRef = useRef({ startX: 0, active: false });

  const onPointerDown = (event) => {
    if (!canSlide) return;
    dragRef.current = { startX: event.clientX, active: true };
  };

  const onPointerUp = (event) => {
    if (!dragRef.current.active) return;
    const deltaX = event.clientX - dragRef.current.startX;
    dragRef.current.active = false;
    const SWIPE_THRESHOLD = 45;
    if (deltaX <= -SWIPE_THRESHOLD) move(1);
    else if (deltaX >= SWIPE_THRESHOLD) move(-1);
  };

  return (
    <div id="projects">
            <div className="section-header">
        <h2 className="section-title">/ software &amp; certifications</h2>
      </div>
      <div className="project-container">
        <div
          className="projects-carousel-shell"
          role="group"
          aria-roledescription="carousel"
          aria-label="Software projects"
          tabIndex={canSlide ? 0 : -1}
          onKeyDown={onKeyDown}
        >
          {canSlide && (
            <button
              className="projects-carousel-btn projects-carousel-btn--prev"
              type="button"
              onClick={() => move(-1)}
              aria-label="Previous projects"
            >
              <ArrowBackIosNewRoundedIcon fontSize={18} />
            </button>
          )}

          <div
            className="projects-carousel-viewport"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            <ul
              className="projects-grid projects-grid--carousel"
              style={{
                ...slideStyle,
                // Unset until measured: Projects.css then sizes the track.
                "--visible-count": measuredCount || undefined,
                "--card-count": projects.length,
              }}
            >
              {projects.map((project, i) => {
                const ProjectIcon = project.icon;
                const isVisible =
                  i >= clampedIndex && i < clampedIndex + visibleCount;
                // Cards clipped out of the carousel window are removed from the
                // tab order and the accessibility tree until they slide in.
                const offscreen = canSlide && !stacked && !isVisible;
                return (
                  <li
                    className={`projects-card${isVisible ? " projects-card--active" : ""}`}
                    key={project.title}
                    aria-hidden={offscreen ? "true" : undefined}
                    inert={offscreen || undefined}
                  >
                    <FadeInSection delay={(i + 1) * 100 + "ms"}>
                      <div className="card-header">
                        <div className="project-icon">
                          <ProjectIcon fontSize={35} />
                        </div>
                        <div className="project-company">{project.company}</div>
                      </div>

                      <div className="card-title" role="heading" aria-level={3}>{project.title}</div>
                      <div className="card-desc">{project.desc}</div>
                      <div className="card-tech">{project.techStack}</div>
                    </FadeInSection>
                  </li>
                );
              })}
            </ul>
          </div>

          {canSlide && (
            <button
              className="projects-carousel-btn projects-carousel-btn--next"
              type="button"
              onClick={() => move(1)}
              aria-label="Next projects"
            >
              <ArrowForwardIosRoundedIcon fontSize={18} />
            </button>
          )}
        </div>

        {canSlide && (
          <div className="projects-carousel-nav">
            <div
              className="projects-carousel-dots"
              role="group"
              aria-label="Choose slide"
            >
              {Array.from({ length: pageCount }, (_, page) => (
                <button
                  key={page}
                  type="button"
                  aria-current={page === clampedIndex ? "true" : undefined}
                  aria-label={`Go to slide ${page + 1} of ${pageCount}`}
                  className={`projects-carousel-dot${
                    page === clampedIndex ? " projects-carousel-dot--active" : ""
                  }`}
                  onClick={() => goTo(page)}
                />
              ))}
            </div>
            <span className="projects-carousel-count" aria-live="polite">
              {clampedIndex + 1} / {pageCount}
            </span>
          </div>
        )}
      </div>

      <FadeInSection>
        <div className="cert-block">
          <div className="cert-block-label">certifications</div>
          <div className="cert-pills">
            {certificates
              .filter((cert) => cert.slug !== "jp-morgan-forage-internship")
              .map((cert) => {
                const CertIcon = cert.icon;
                return (
                  <button
                    key={cert.slug}
                    type="button"
                    className="cert-pill"
                    onClick={() => setActiveCert(cert)}
                    title={`View ${cert.title} certificate`}
                  >
                  <span className="cert-pill-icon">
                    <CertIcon fontSize={18} />
                  </span>
                  <span className="cert-pill-name">{cert.title}</span>
                  <span className="cert-pill-issuer">{cert.issuer}</span>
                  <span className="cert-pill-arrow">
                    <NorthEastRoundedIcon fontSize={15} />
                  </span>
                  </button>
                );
              })}
          </div>
        </div>
      </FadeInSection>

      {activeCert && (
        <PdfViewerModal
          title={`${activeCert.title} — ${activeCert.issuer}`}
          src={activeCert.file}
          shareUrl={`${window.location.origin}/certificate/${activeCert.slug}`}
          onClose={() => setActiveCert(null)}
        />
      )}
    </div>
  );
};

export default Projects;
