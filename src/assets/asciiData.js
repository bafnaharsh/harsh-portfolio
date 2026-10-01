// Decoder for the pre-computed ASCII portrait particle data.
//
// The particles themselves (generated once from public/profile.webp; do not
// edit by hand) live in one module per canvas size, src/assets/asciiBlob220.js,
// asciiBlob280.js and asciiBlob400.js, each exporting a single base64 string.
// Splitting them means a visitor only downloads the size their viewport uses
// (2.5 kB gzip on a phone instead of 11 kB), and index.html preloads that one
// module in parallel with the main bundle (see asciiPreload in vite.config.js)
// instead of it being requested only after the app has booted.
//
// Stored as a base64 blob per size instead of an array of {x, y, char, alpha}
// objects: the old literal form was 300 kB of source that V8 had to parse and
// turn into 6825 objects for every size on first load.
//
// Layout per blob (n = byteLength / 6):
//   [0 , 2n) int16 LE delta-encoded x, tenths of a CSS pixel
//   [2n, 4n) int16 LE delta-encoded y, tenths of a CSS pixel
//   [4n, 5n) uint8    index into ASCII_CHARS
//   [5n, 6n) uint8    alpha in hundredths
// Tenths/hundredths are exact: the generator asserts every source value is a
// whole number of tenths (x, y) or hundredths (alpha) and re-decodes its own
// output, comparing every x / y / char / alpha of all
// 6825 particles with Object.is before writing.
//
// This module has no imports and no side effects, so both the page and the
// portrait's render worker (src/assets/asciiPortrait.worker.js) can use it.

export const ASCII_CHARS = " .:-=+*#%@";

export const ASCII_SIZES = [220, 280, 400];

/**
 * Decode one size's blob into a structure-of-arrays particle table.
 * @param {string} b64 the default export of src/assets/asciiBlob<size>.js
 * @returns {{count: number, x: Float64Array, y: Float64Array,
 *            charIndex: Uint8Array, alpha: Float64Array}}
 */
export function decodeAsciiBlob(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);

  const count = len / 6;
  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const alpha = new Float64Array(count);
  const yOffset = count * 2;
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < count; i++) {
    const j = i * 2;
    // int16 little-endian, sign-extended without relying on platform byte order.
    ax += ((bytes[j] | (bytes[j + 1] << 8)) << 16) >> 16;
    ay += ((bytes[yOffset + j] | (bytes[yOffset + j + 1] << 8)) << 16) >> 16;
    x[i] = ax / 10;
    y[i] = ay / 10;
    alpha[i] = bytes[count * 5 + i] / 100;
  }
  const charIndex = bytes.subarray(count * 4, count * 5);

  return { count, x, y, charIndex, alpha };
}
