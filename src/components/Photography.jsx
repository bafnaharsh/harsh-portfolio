import React, { useState } from "react";
import "../styles/Photography.css";
import FadeInSection from "./FadeInSection";
import Lightbox from "./Lightbox";
import Photo from "./Photo";
import { Link } from "../lib/router";
import { photos, photographyDescription } from "../data/photos";

// Rendered width of .photography-image: 1 column <=480px, 2 columns <=768px,
// 3 columns in a 1000px-max container above that (measured, see Photography.css).
const WIDTHS = [
  { when: "(max-width: 480px)", width: "100vw - 68px" },
  { when: "(max-width: 768px)", width: "50vw - 44px" },
  { when: "(max-width: 1096px)", width: "33.4vw - 60px" },
  { width: "320px" },
];

const Photography = () => {
  const [hiddenPhotos, setHiddenPhotos] = useState(() => new Set());
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const visiblePhotos = photos.filter((photo) => !hiddenPhotos.has(photo.src));

  return (
    <div id="photography">
      <div className="section-header">
        <h2 className="section-title">/ hobby</h2>
        <Link to="/photography" className="explore-link">
          Explore collection
        </Link>
      </div>
      <FadeInSection delay="200ms">
        <div className="photography-description">{photographyDescription}</div>
      </FadeInSection>
      <div className="photography-container">
        <div className="photography-grid">
          {visiblePhotos.length === 0 && (
            <FadeInSection delay="100ms">
              <div className="photography-empty">
                Add photos to public/assets/photography to show this collection.
              </div>
            </FadeInSection>
                    )}
          {visiblePhotos.map((photo, i) => (
            <FadeInSection key={photo.src} delay={(i + 1) * 100 + "ms"}>
              <button
                type="button"
                className="photography-card"
                onClick={() => setLightboxIndex(i)}
                aria-label={`View ${photo.title} full size`}
              >
                <Photo
                  photo={photo}
                  widths={WIDTHS}
                  className="photography-image"
                  loading="lazy"
                  onError={() => setHiddenPhotos((current) => new Set(current).add(photo.src))}
                />
              </button>
            </FadeInSection>
          ))}
        </div>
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

export default Photography;
