import React from "react";

// One of the site's photos at the size it is shown, as AVIF (about a third
// smaller for the same quality) with the WebP for browsers without it.
// scripts/optimize-images.mjs makes the files:
//   <name>.webp + .avif             full size
//   <name>-<W>w.webp + .avif        for each W in the photo's `variants`

const sources = (photo, ext) =>
  [...(photo.variants || []).map((w) => [`-${w}w`, w]), ["", photo.width]]
    .map(([suffix, w]) => `${photo.src.replace(/\.webp$/, `${suffix}.${ext}`)} ${w}w`)
    .join(", ");

// `widths` lists { when, width }: a media condition (none on the last one) and
// the width the photo is shown at. Phones with 3x screens get 2x files: the
// difference is not visible at arm's length, the download is half, and full size
// is one tap away in the viewer.
const DENSE = "(min-resolution: 2.5dppx)";
const sizesFor = (widths) =>
  [
    ...widths.map(({ when, width }) => `${when ? `${DENSE} and ${when}` : DENSE} calc((${width}) * 0.67)`),
    ...widths.map(({ when, width }) => (when ? `${when} calc(${width})` : width)),
  ].join(", ");

/**
 * Without `widths` it is the full-size file. Other props go to the <img>.
 *
 * Preact sets an element's attributes one by one, in the order written here,
 * before it is inside its <picture>. Safari starts downloading at `src`, so that
 * comes last, and a photo built in the browser is always lazy: an eager one
 * would fetch the WebP and then the AVIF as well. `loading="eager"` is for the
 * pre-rendered HTML.
 */
const Photo = ({ photo, widths, loading, ...img }) => {
  const sizes = widths && sizesFor(widths);
  return (
    <picture>
      <source
        type="image/avif"
        srcSet={widths ? sources(photo, "avif") : photo.src.replace(/\.webp$/, ".avif")}
        sizes={sizes}
      />
      <img
        {...img}
        loading={import.meta.env.SSR ? loading : "lazy"}
        width={photo.width}
        height={photo.height}
        alt={photo.title}
        decoding="async"
        sizes={sizes}
        srcSet={widths && sources(photo, "webp")}
        src={photo.src}
      />
    </picture>
  );
};

export default Photo;
