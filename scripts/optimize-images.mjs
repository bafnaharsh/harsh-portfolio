// Image optimiser for the photography strip/gallery, the about photo and the
// JSON-LD profile image. Idempotent: running it twice changes nothing.
//
// Usage:
//   node scripts/optimize-images.mjs              # create missing outputs, skip up-to-date ones
//   node scripts/optimize-images.mjs --dry-run    # report what would be written, write nothing
//   node scripts/optimize-images.mjs --force      # rebuild responsive variants that already exist
//   node scripts/optimize-images.mjs --dims <file…>  # print real pixel dimensions of image files
//   CHROMIUM_PATH=/path/to/chrome node scripts/optimize-images.mjs   # use an existing Chrome
//
// What it does (all under public/):
//   1. Sources: assets/photography/*.{jpg,jpeg,png,gif} with no .webp of the same
//      name yet are converted once to <name>.webp (longest side <= 1600px, q 0.82).
//      An existing <name>.webp is the "original" and is never re-encoded.
//   2. Variants: for every original assets/photography/<name>.webp it writes
//      <name>-<W>w.webp for W in VARIANT_WIDTHS that are smaller than the original
//      (never upscaled), at q 0.8. A variant is always generated from the original,
//      never from another variant, and is skipped when it already exists (so the
//      loss never compounds on re-runs). Use --force after replacing an original.
//      After adding or changing a photo, copy the printed `variants: [...]` array
//      into that photo's entry in src/data/portfolio.js (photography.photos); the
//      grid <img>s build srcset from it. The Lightbox keeps the full-size original.
//      <name>-64w.webp is the blurred backdrop behind a photo in the reels.
//   3. assets/about-harsh.webp -> 600x600 q 0.85, and profile.webp -> longest side
//      <= 800px q 0.72. Both are re-encoded in place ONLY when they are larger than
//      the target, so an already-optimised file is left untouched. The about photo
//      also gets a 300px variant.
//
//   4. AVIF: an .avif next to every photo .webp from steps 2 and 3, which is what
//      almost every browser downloads (src/components/Photo.jsx). Always made from
//      the original, at qualities picked so that each one is at least as close to
//      it (SSIM and VMAF) as the WebP of the same size.
//
// Chromium (Playwright, already a devDependency) is the WebP codec: each file is
// decoded from a data: URL, drawn into a <canvas> with step-wise halving for
// clean downscaling, then re-encoded with canvas.toDataURL("image/webp", q).
// It cannot write AVIF, so step 4 needs ffmpeg (with libaom) on the PATH.
// No extra npm packages needed.

import { chromium } from "playwright";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { extname, basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PHOTO_DIR = join(ROOT, "public", "assets", "photography");
const ABOUT_FILE = join(ROOT, "public", "assets", "about-harsh.webp");
const PROFILE_FILE = join(ROOT, "public", "profile.webp");

const VARIANT_WIDTHS = [480, 640, 800]; // 640: most phones, see DENSE in Photo.jsx
const BACKDROP_WIDTH = 64;
const ABOUT_WIDTH = 300;
const VARIANT_QUALITY = 0.8;
const VARIANT_RE = /-\d+w\.webp$/i;
// libaom CRF (lower is better). Larger files are looked at more closely.
const avifCrf = (width) => (width <= 480 ? 28 : width <= 800 ? 26 : 22);

const MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const toDataUrl = (file) => {
  const type = MIME[extname(file).toLowerCase()] || "application/octet-stream";
  return `data:${type};base64,${readFileSync(file).toString("base64")}`;
};

// Decode + re-encode inside the page. `plan` is {maxSide}, {width} or {width,height}.
async function encode(page, dataUrl, plan, quality) {
  return page.evaluate(
    async ({ dataUrl, plan, quality }) => {
      const img = new Image();
      img.decoding = "sync";
      await new Promise((ok, fail) => {
        img.onload = ok;
        img.onerror = () => fail(new Error("decode failed"));
        img.src = dataUrl;
      });
      const sw = img.naturalWidth;
      const sh = img.naturalHeight;

      let tw;
      let th;
      if (plan.width && plan.height) {
        tw = plan.width;
        th = plan.height;
      } else if (plan.width) {
        tw = Math.min(plan.width, sw); // never upscale
        th = Math.round((sh * tw) / sw);
      } else {
        const long = Math.max(sw, sh);
        if (long <= plan.maxSide) {
          tw = sw;
          th = sh; // never upscale
        } else if (sw >= sh) {
          tw = plan.maxSide;
          th = Math.round((sh * plan.maxSide) / sw);
        } else {
          th = plan.maxSide;
          tw = Math.round((sw * plan.maxSide) / sh);
        }
      }

      // Step-wise halving keeps detail when shrinking a lot in one go.
      let cur = document.createElement("canvas");
      cur.width = sw;
      cur.height = sh;
      let ctx = cur.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0);

      let cw = sw;
      let ch = sh;
      while (cw > tw * 2 && ch > th * 2) {
        const nw = Math.max(tw, Math.round(cw / 2));
        const nh = Math.max(th, Math.round(ch / 2));
        const next = document.createElement("canvas");
        next.width = nw;
        next.height = nh;
        const nctx = next.getContext("2d");
        nctx.imageSmoothingEnabled = true;
        nctx.imageSmoothingQuality = "high";
        nctx.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
        cur = next;
        cw = nw;
        ch = nh;
      }

      const out = document.createElement("canvas");
      out.width = tw;
      out.height = th;
      const octx = out.getContext("2d");
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);

      const url = out.toDataURL("image/webp", quality);
      if (!url.startsWith("data:image/webp")) throw new Error("webp encoding unsupported");
      return { sw, sh, tw, th, b64: url.slice(url.indexOf(",") + 1) };
    },
    { dataUrl, plan, quality }
  );
}

async function readDims(page, file) {
  return page.evaluate(async (url) => {
    const img = new Image();
    await new Promise((ok, fail) => {
      img.onload = ok;
      img.onerror = () => fail(new Error("decode failed"));
      img.src = url;
    });
    return { w: img.naturalWidth, h: img.naturalHeight };
  }, toDataUrl(file));
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const dimsIdx = args.indexOf("--dims");

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage();
await page.goto("about:blank");

if (dimsIdx !== -1) {
  for (const f of args.slice(dimsIdx + 1)) {
    const abs = resolve(f);
    const { w, h } = await readDims(page, abs);
    console.log(`${basename(abs)}\t${w}x${h}\t${statSync(abs).size} bytes`);
  }
  await browser.close();
  process.exit(0);
}

let written = 0;
let skipped = 0;
async function run(src, dst, plan, quality) {
  const before = statSync(src).size;
  const r = await encode(page, toDataUrl(src), plan, quality);
  const buf = Buffer.from(r.b64, "base64");
  if (!dryRun) writeFileSync(dst, buf);
  written++;
  console.log(
    `${dryRun ? "[dry] " : ""}${basename(src)} ${r.sw}x${r.sh} ${before}B  ->  ${basename(dst)} ${r.tw}x${r.th} ${buf.length}B`
  );
  return r;
}
const skip = (file, why) => {
  skipped++;
  console.log(`skip ${basename(file)} (${why})`);
};

// 1. One-off conversion of non-webp sources into originals.
for (const name of readdirSync(PHOTO_DIR)) {
  const ext = extname(name).toLowerCase();
  if (!MIME[ext] || ext === ".webp") continue;
  const src = join(PHOTO_DIR, name);
  const dst = join(PHOTO_DIR, basename(name, extname(name)) + ".webp");
  if (existsSync(dst)) skip(dst, "original webp already exists");
  else await run(src, dst, { maxSide: 1600 }, 0.82);
}

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
if (!hasFfmpeg) console.warn("ffmpeg not found: AVIF files will not be made or refreshed");

/** <webp>.avif at that WebP's exact size, encoded from the original `src`. */
async function avif(src, webp) {
  const dst = webp.replace(/\.webp$/, ".avif");
  if (!force && existsSync(dst)) return skip(dst, "already exists");
  if (!hasFfmpeg) return skip(dst, "no ffmpeg");
  // In a dry run the WebP itself may not exist yet.
  if (!existsSync(webp)) return skip(dst, "dry run");
  const { w, h } = await readDims(page, webp);
  written++;
  if (!dryRun) {
    // WebP stores BT.601 colour: keep it (and say so) instead of converting,
    // which would darken the photo by a level or two of rounding.
    const filter = `scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p`;
    const color = ["-colorspace", "smpte170m", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv"];
    const codec = ["-c:v", "libaom-av1", "-still-picture", "1", "-crf", String(avifCrf(w)), "-b:v", "0", "-cpu-used", "2"];
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", filter, "-frames:v", "1", ...codec, ...color, dst], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`ffmpeg failed for ${dst}: ${r.stderr}`);
    console.log(`${basename(webp)} ${statSync(webp).size}B  ->  ${basename(dst)} ${w}x${h} ${statSync(dst).size}B`);
  }
}

// 2. Responsive variants from each original.
const summary = [];
for (const name of readdirSync(PHOTO_DIR).sort()) {
  if (extname(name).toLowerCase() !== ".webp" || VARIANT_RE.test(name)) continue;
  const src = join(PHOTO_DIR, name);
  const { w, h } = await readDims(page, src);
  const variants = VARIANT_WIDTHS.filter((vw) => vw < w);
  for (const vw of [BACKDROP_WIDTH, ...variants]) {
    const dst = join(PHOTO_DIR, `${basename(name, ".webp")}-${vw}w.webp`);
    if (!force && existsSync(dst)) skip(dst, "already exists");
    else await run(src, dst, { width: vw }, VARIANT_QUALITY);
    if (vw !== BACKDROP_WIDTH) await avif(src, dst);
  }
  await avif(src, src);
  summary.push(`${name} ${w}x${h}  variants: ${JSON.stringify(variants)}`);
}

// 3. Single-size images, re-encoded in place only while larger than the target.
const about = await readDims(page, ABOUT_FILE);
if (about.w <= 600 && about.h <= 600) skip(ABOUT_FILE, `already ${about.w}x${about.h}`);
else await run(ABOUT_FILE, ABOUT_FILE, { width: 600, height: 600 }, 0.85);
const aboutSmall = ABOUT_FILE.replace(/\.webp$/, `-${ABOUT_WIDTH}w.webp`);
if (!force && existsSync(aboutSmall)) skip(aboutSmall, "already exists");
else await run(ABOUT_FILE, aboutSmall, { width: ABOUT_WIDTH }, VARIANT_QUALITY);
await avif(ABOUT_FILE, aboutSmall);
await avif(ABOUT_FILE, ABOUT_FILE);

const profile = await readDims(page, PROFILE_FILE);
if (Math.max(profile.w, profile.h) <= 800) skip(PROFILE_FILE, `already ${profile.w}x${profile.h}`);
else await run(PROFILE_FILE, PROFILE_FILE, { maxSide: 800 }, 0.72);

console.log(`\n${written} written, ${skipped} skipped${dryRun ? " (dry run)" : ""}`);
console.log("portfolio.js photography.photos variants:\n  " + summary.join("\n  "));

await browser.close();
