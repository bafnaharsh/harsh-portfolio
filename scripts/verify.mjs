// Local regression check: every route on hard refresh + the pill/reels checklist.
//
//   node scripts/verify.mjs [baseUrl]      (default http://localhost:8888)
//   CHROMIUM_PATH=/path/to/chrome node scripts/verify.mjs [baseUrl]
//
// Prints one PASS/FAIL line per step and exits non-zero on any failure.
// Requires the site to already be running at baseUrl (e.g. `netlify serve`).
import { chromium } from "playwright";

const BASE = (process.argv[2] || "http://localhost:8888").replace(/\/$/, "");
const results = [];
const check = (id, ok, detail = "") => {
  results.push({ id, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}${detail ? "  — " + detail : ""}`);
};

const ROUTES = [
  ["/", (d) => d.text.includes("hi, harsh") && d.navbar],
  ["/photography", (d) => d.text.includes("/ photography") && d.navbar],
  ["/resume", (d) => d.h1.includes("Resume")],
  ["/certificate/google-cloud-engineer", (d) => d.h1.includes("Associate Cloud Engineer")],
  ["/certificate/google-ml-engineer", (d) => d.h1.includes("Professional ML Engineer")],
  ["/certificate/jp-morgan-forage-internship", (d) => d.h1.includes("JP Morgan Forage Internship")],
  ["/certificate/one-for-all", (d) => d.h1.includes("One for All")],
  ["/certificate/think-tank", (d) => d.h1.includes("Think Tank")],
  ["/certificate/consider-it-done", (d) => d.h1.includes("Consider It Done")],
  ["/cert/think-tank", (d) => d.h1.includes("Think Tank")],
  ["/?view=agent", (d) => d.status === 200],
  ["/photography?view=agent", (d) => d.status === 200],
];

// CHROMIUM_PATH points at an existing Chrome/Chromium when Playwright's bundled
// browser is not installed on this machine.
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);

async function open(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  page.on("response", (r) => {
    const u = r.url();
    if (r.status() >= 400 && !u.includes("/.netlify/scripts/rum")) errors.push(`HTTP ${r.status()} ${u}`);
  });
  return { ctx, page, errors };
}

// ---------- Routes: hard load at desktop and phone ----------
for (const [route, ok] of ROUTES) {
  for (const [label, w, h] of [["desktop", 1280, 800], ["phone", 390, 844]]) {
    const { ctx, page, errors } = await open(w, h);
    let status = 0;
    try {
      const resp = await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 60000 });
      status = resp?.status() ?? 0;
      await page.waitForTimeout(800);
      const d = await page.evaluate(() => ({
        text: document.body.innerText,
        h1: [...document.querySelectorAll("h1")].map((h) => h.innerText).join(" | "),
        navbar: !!document.querySelector(".navbar"),
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth,
      }));
      d.status = status;
      check(`route ${route} [${label}]`, status === 200 && ok(d), `HTTP ${status}`);
      check(`no horizontal scroll ${route} [${label}]`, d.scrollW <= d.innerW, `${d.scrollW}/${d.innerW}`);
      check(`no console errors ${route} [${label}]`, errors.length === 0, errors.join(" ; ").slice(0, 300));
    } catch (e) {
      check(`route ${route} [${label}]`, false, e.message.slice(0, 200));
    }
    await ctx.close();
  }
}

// ---------- Unknown paths must be a real HTTP 404 (static 404.html) ----------
{
  const { ctx, page } = await open(1280, 800);
  for (const p of ["/this-path-does-not-exist", "/.well-known/openid-configuration", "/certificate/bogus-slug"]) {
    const resp = await page.goto(BASE + p, { waitUntil: "load" });
    check(`real 404 for ${p}`, resp.status() === 404 && (await page.title()).startsWith("Page not found"), `HTTP ${resp.status()}`);
  }
  await ctx.close();
}

// ---------- Human/Agent pill + Reels checklist ----------
{
  const { ctx, page, errors } = await open(1280, 800);
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const q = (sel) => page.locator(sel).count();

  const links = await page.$$eval(".navbar-nav.me-auto .nav-link:not(.nav-link--reels-menu)", (as) => as.map((a) => a.textContent.trim()));
  check("Navbar has no Home or Reels link", !links.includes("Home") && !links.includes("Reels"), links.join(","));
  check("Navbar reads About / Work / Showcase / Edu / Hobby", links.join(",") === "About,Work,Showcase,Edu,Hobby", links.join(","));
  check("Reels pill reads 'doomscroll'", (await page.textContent(".reels-pill").catch(() => ""))?.trim() === "doomscroll");
  check("No game mode left", (await q(".robot-game-canvas, .cell-counter")) === 0 && (await page.getByText(/game mode/i).count()) === 0);
  check("Pill has Human and Agent only", (await q(".view-toggle-option")) === 2);

  await page.click(".reels-pill");
  await page.waitForTimeout(1200);
  check("Reels pill opens /reels", page.url().endsWith("/reels") && (await q(".ig-reel")) > 10);
  check("Reels back button says Portfolio", (await page.textContent(".ig-back").catch(() => ""))?.includes("Portfolio"));
  await page.click(".ig-back");
  await page.waitForTimeout(800);
  check("Back button returns to the portfolio", new URL(page.url()).pathname === "/" && (await q(".navbar")) === 1);

  check("Zero console errors", errors.length === 0, errors.join(" ; ").slice(0, 300));
  await ctx.close();

  // A malformed percent-escape in the hash must never take a page down.
  {
    const { ctx: cb, page: pb } = await open(1280, 800);
    const pageErrors = [];
    pb.on("pageerror", (e) => pageErrors.push(e.message));
    for (const route of ["/", "/photography", "/resume", "/reels"]) {
      await pb.goto(BASE + route + "#%E0%A4%A", { waitUntil: "networkidle" });
      await pb.waitForTimeout(500);
      check(`Malformed hash is harmless on ${route}`, pageErrors.length === 0 && (await pb.locator(".navbar, .ig-feed").count()) > 0, pageErrors.join(" ; "));
    }
    await cb.close();
  }

  // The floating pill is homepage-only: subpages keep their own heading and back arrow.
  {
    const { ctx: cs, page: ps } = await open(1280, 800);
    await ps.goto(BASE + "/photography", { waitUntil: "networkidle" }); await ps.waitForTimeout(400);
    check("No floating Reels pill on /photography", (await ps.locator(".reels-pill").count()) === 0);
    await cs.close();
  }

  // Phones: the pill is Human/Agent, and the reels start unmuted.
  const { ctx: c2, page: p2 } = await open(390, 844);
  await p2.goto(BASE + "/reels", { waitUntil: "networkidle" }); await p2.waitForTimeout(800);
  check("Reels start unmuted (sound button offers to turn it off)", (await p2.getAttribute(".ig-sound", "aria-label")) === "Turn sound off");
  await c2.close();

  // On a phone the floating pill is hidden; the menu carries the Reels link, and nothing covers the open menu.
  {
    const { ctx: c3, page: p3 } = await open(390, 844);
    await p3.goto(BASE + "/", { waitUntil: "networkidle" }); await p3.waitForTimeout(500);
    check("Floating pill hidden on phones", (await p3.locator(".reels-pill").isVisible()) === false);
    await p3.click(".navbar-toggler"); await p3.waitForTimeout(600);
    check("Menu offers the Reels link", await p3.locator(".nav-link--reels-menu").isVisible());
    const hit = await p3.evaluate(() => {
      const a = document.querySelector('#basic-navbar-nav a[href="/#about"]').getBoundingClientRect();
      return document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)?.closest("a")?.getAttribute("href");
    });
    check("Nothing covers the first menu item", hit === "/#about", String(hit));
    await c3.close();
  }
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ` — FAILED: ${failed.map((f) => f.id).join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
