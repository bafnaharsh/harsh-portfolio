import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CloseRoundedIcon, ArrowBackIosNewRoundedIcon, ArrowForwardIosRoundedIcon } from "./Icons";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useScrollLock } from "../hooks/useScrollLock";
import { useSwipe } from "../hooks/useSwipe";
import Photo from "./Photo";
import "../styles/Lightbox.css";

/** The size of this photo that the page behind the viewer already has. */
const loadedCopy = (photo) =>
  [...document.images].find((img) => img.getAttribute("src") === photo.src && img.naturalWidth)?.currentSrc;

// Full-screen photo viewer with prev/next navigation. Mirrors PdfViewerModal's
// portal + Escape-to-close + body-scroll-lock pattern.
//
// Props:
//   photos   - array of { src, title, width, height }
//   index    - currently shown photo index
//   onClose  - called when the overlay is dismissed
//   onIndex  - called with the next index when navigating (wraps around)
const Lightbox = ({ photos, index, onClose, onIndex }) => {
  const photo = photos[index];
  const hasMultiple = photos.length > 1;
  const closeRef = useRef(null);
  const overlayRef = useRef(null);
  const figureRef = useRef(null);
  useFocusTrap(overlayRef);
  useScrollLock();

  // Dialog focus management: move focus into the overlay on open and restore
  // it to the trigger (the photography card) when the overlay closes.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    if (closeRef.current) closeRef.current.focus({ preventScroll: true });
    return () => {
      if (previouslyFocused && typeof previouslyFocused.focus === "function") {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  const neighbour = (direction) => (index + direction + photos.length) % photos.length;
  const goTo = (direction) => onIndex(neighbour(direction));
  const swipe = useSwipe(goTo, (x) => {
    if (figureRef.current) figureRef.current.style.translate = `${x}px`;
  });

  // Once this photo is in, fetch the ones on either side so they open at once.
  const fetchNeighbours = (event) => {
    if (!hasMultiple || navigator.connection?.saveData) return;
    const type = event.currentTarget.currentSrc.split(".").pop(); // avif or webp
    for (const direction of [1, -1]) {
      new Image().src = photos[neighbour(direction)].src.replace(/webp$/, type);
    }
  };

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight" && hasMultiple) goTo(1);
      else if (event.key === "ArrowLeft" && hasMultiple) goTo(-1);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, hasMultiple, onClose]);

  if (!photo) return null;
  const placeholder = loadedCopy(photo);

  const viewer = (
    <div
      ref={overlayRef}
      className="lightbox-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
      {...(hasMultiple && swipe)}
    >
      <button
        className="lightbox-close"
        type="button"
        ref={closeRef}
        onClick={onClose}
        aria-label="Close photo viewer"
      >
        <CloseRoundedIcon />
      </button>

      {hasMultiple && (
        <button
          className="lightbox-nav lightbox-nav--prev"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            goTo(-1);
          }}
          aria-label="Previous photo"
        >
          <ArrowBackIosNewRoundedIcon fontSize={20} />
        </button>
      )}

      <figure
        ref={figureRef}
        className="lightbox-figure"
        onClick={(event) => event.stopPropagation()}
      >
        <Photo
          key={photo.src}
          photo={photo}
          className="lightbox-image"
          style={{
            "--width": `${photo.width}px`,
            "--ratio": photo.width / photo.height,
            backgroundImage: placeholder && `url("${placeholder}")`,
          }}
          onLoad={fetchNeighbours}
        />
        <figcaption className="lightbox-caption">
          <span>{photo.title}</span>
          {hasMultiple && (
            <span className="lightbox-count">
              {index + 1} / {photos.length}
            </span>
          )}
        </figcaption>
      </figure>

      {hasMultiple && (
        <button
          className="lightbox-nav lightbox-nav--next"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            goTo(1);
          }}
          aria-label="Next photo"
        >
          <ArrowForwardIosRoundedIcon fontSize={20} />
        </button>
      )}
    </div>
  );

  return createPortal(viewer, document.body);
};

export default Lightbox;
