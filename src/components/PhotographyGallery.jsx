import React, { useState } from "react";
import "../styles/ArtGallery.css";
import FadeInSection from "./FadeInSection";
import Lightbox from "./Lightbox";
import Photo from "./Photo";
import { Link } from "../lib/router";
import { ArrowBackRoundedIcon } from "./Icons";
import { photos as sharedPhotos, photographyDescription } from "../data/photos";

// Gallery shows the collection in reverse of the homepage strip.
const photos = [...sharedPhotos].reverse();

// Rendered width of .gallery-image: 1 column <=480px, else 2 columns in a
// 1000px-max page (measured; slightly generous between 769 and 999px).
const WIDTHS = [
  { when: "(max-width: 480px)", width: "100vw - 108px" },
  { when: "(max-width: 999px)", width: "50vw - 30px" },
  { width: "470px" },
];

const PhotographyGallery = () => {
  const [hiddenPhotos, setHiddenPhotos] = useState(() => new Set());
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const visiblePhotos = photos.filter((photo) => !hiddenPhotos.has(photo.src));

  return (
    <div className="art-gallery-page">
      <div className="section-header">
        <Link to="/#photography" className="back-button" aria-label="Back to home">
          <ArrowBackRoundedIcon aria-hidden="true" />
        </Link>
        <h1 className="section-title">/ photography</h1>
      </div>
      <FadeInSection delay="200ms">
        <div className="gallery-description">{photographyDescription}</div>
      </FadeInSection>
      <div className="gallery-grid">
        {visiblePhotos.length === 0 && (
          <FadeInSection delay="100ms">
            <div className="gallery-empty">
              Add photos to public/assets/photography to show this collection.
            </div>
          </FadeInSection>
        )}
        {visiblePhotos.map((photo, i) => (
          <FadeInSection key={photo.src} delay={(i + 1) * 100 + "ms"}>
            <button
              type="button"
              className="gallery-card"
              onClick={() => setLightboxIndex(i)}
              aria-label={`View ${photo.title} full size`}
            >
              {/* The first photo is what the visitor came for: fetch it at once. */}
              <Photo
                photo={photo}
                widths={WIDTHS}
                className="gallery-image"
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : undefined}
                onError={() => setHiddenPhotos((current) => new Set(current).add(photo.src))}
              />
            </button>
          </FadeInSection>
        ))}
      </div>

      {lightboxIndex !== null && (
        <Lightbox
          photos={visiblePhotos}
          index={lightboxIndex}
          onIndex={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  );
};

export default PhotographyGallery;
