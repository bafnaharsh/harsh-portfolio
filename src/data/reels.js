// The /reels feed: the same portfolio content re-cut as short vertical
// "reels" (one screen each). Pure and deterministic, so the pre-rendered HTML
// and the browser's first render are identical. Nothing here is new content.
//
// `music` is { style, seed, name }: src/lib/reelAudio.js turns it into that
// reel's own generated loop (key, progression, tempo and melody all follow
// from the seed, so no two reels sound the same). `tone` picks one of the
// gradient backdrops in Reels.css.
import { portfolio } from "./portfolio.js";

const { profile, about, experience, projects, skills, education, certifications, photography } = portfolio;

const slugify = (s) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const hashtag = (s) => "#" + s.replace(/\(.*?\)/g, "").replace(/[^A-Za-z0-9]+/g, "");

const STOP = new Set(["a", "an", "the", "in", "of", "for", "to", "with", "and", "across", "by", "from", "per", "over", "under", "within", "at"]);

/**
 * The most headline-worthy number in a list of sentences, e.g.
 * "indexing a 1.5M+ SKU product catalog" → { value: 1.5, unit: "M+", label: "SKU product catalog" }.
 * Numbers carrying a magnitude (K/M), a "+" or a "%" win over bare numbers,
 * and "under 2 minutes" / "over 100,000" keep their sense as "<2" / ">100,000".
 */
export function extractStat(sentences) {
  let best = null;
  const re = /(?<![\w.,-])(\d[\d,]*(?:\.\d+)?)\s?([KMB])?(\+)?\s?(%)?(?!\w)/g;
  for (const sentence of sentences) {
    for (const m of sentence.matchAll(re)) {
      const raw = m[1].replace(/,/g, "");
      const value = Number(raw);
      if (!Number.isFinite(value) || value === 0) continue;
      // Skip years and version-like numbers.
      if (!m[2] && !m[3] && !m[4] && value >= 1900 && value <= 2100) continue;
      const before = sentence.slice(0, m.index).trim().split(/\s+/).pop()?.toLowerCase();
      const prefix = m[3] ? "" : before === "under" ? "<" : before === "over" ? ">" : "";
      const score =
        (m[2] ? 4 : 0) + (m[3] ? 2 : 0) + (m[4] ? 3 : 0) + (value >= 1000 ? 2 : 0) + (value > 1 ? 1 : 0) + (prefix ? 3 : 0);
      const after = sentence
        .slice(m.index + m[0].length)
        .replace(/^[\s/-]+/, "")
        .split(/[,.;:()]/)[0]
        .split(/\s+/)
        .filter(Boolean);
      const words = [];
      for (const w of after) {
        if (words.length >= 3) break;
        if (STOP.has(w.toLowerCase())) {
          if (words.length) break; // "minutes by completely" → "minutes"
          continue;
        }
        words.push(w);
      }
      while (words.length && STOP.has(words[words.length - 1].toLowerCase())) words.pop();
      if (!words.length) continue;
      const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
      const stat = {
        value,
        prefix,
        decimals,
        grouped: m[1].includes(","),
        unit: `${m[2] || ""}${m[3] || ""}${m[4] || ""}`,
        label: words.join(" "),
        score,
      };
      // Ties go to the later sentence: results usually come last.
      if (!best || stat.score >= best.score) best = stat;
    }
  }
  return best;
}

const aboutText = about.paragraphs.map((p) => p.map((seg) => seg.text).join("").trim());

export function buildReels() {
  const core = [];

  core.push({
    id: "intro",
    type: "intro",
    section: "hello",
    music: { style: "synthwave", seed: 1, name: "sunrise anthem" },
    tone: 0,
    title: profile.name,
    subtitle: profile.role,
    location: profile.location,
    caption: "a portfolio, but make it a feed. swipe up ↑",
    tags: profile.knowsAbout.slice(0, 4).map(hashtag),
  });

  core.push({
    id: "about",
    type: "about",
    section: "about",
    music: { style: "lofi", seed: 2, name: "late-night lofi" },
    tone: 0,
    title: "about me",
    lines: aboutText,
    chips: about.techStack,
    caption: about.techIntro.toLowerCase(),
    tags: about.techStack.slice(0, 3).map(hashtag),
  });

  const JOB_MUSIC = [
    { style: "techno", seed: 11, name: "deep pulse" },
    { style: "house", seed: 12, name: "trading floor" },
  ];
  // A job or project without its own song cycles through these.
  const MORE_JOB_STYLES = ["funk", "acid", "dnb"];
  experience.forEach((job, i) => {
    core.push({
      id: `job-${slugify(job.company)}`,
      type: "job",
      section: "experience",
      music: JOB_MUSIC[i] || { style: MORE_JOB_STYLES[i % 3], seed: 20 + i, name: `${job.company.toLowerCase()} loop` },
      tone: i + 1,
      title: job.company,
      subtitle: job.role,
      meta: `${job.start} — ${job.end} · ${job.location}`,
      stat: extractStat(job.bullets),
      details: job.bullets,
      caption: `pov: you're shipping at ${job.company}`,
      tags: [hashtag(job.company), "#" + job.role.split(" ").map((w) => w[0]).join("")],
      certificateSlug: job.certificateSlug,
    });
  });

  const PROJECT_MUSIC = [
    { style: "acid", seed: 31, name: "query quest" },
    { style: "trap", seed: 32, name: "catalog chase" },
    { style: "funk", seed: 33, name: "inbox arcade" },
    { style: "house", seed: 34, name: "water table" },
    { style: "dnb", seed: 35, name: "ticker tape" },
  ];
  const MORE_PROJECT_STYLES = ["bossa", "idm", "synthwave"];
  projects.forEach((p, i) => {
    core.push({
      id: `project-${p.slug}`,
      type: "project",
      section: "projects",
      music: PROJECT_MUSIC[i] || { style: MORE_PROJECT_STYLES[i % 3], seed: 40 + i, name: `${p.slug} loop` },
      tone: (i % 5) + 1,
      title: p.title,
      subtitle: `built at ${p.company}`,
      summary: p.summary,
      chips: p.stack,
      stat: extractStat([...p.details, p.summary]),
      details: p.details,
      caption: p.summary,
      tags: p.stack.slice(0, 4).map(hashtag),
    });
  });

  core.push({
    id: "skills",
    type: "skills",
    section: "skills",
    music: { style: "idm", seed: 3, name: "stack glitch" },
    tone: 0,
    title: "the stack",
    groups: skills.map((g) => ({ group: g.group, items: g.items.slice(0, 8) })),
    details: skills.map((g) => `${g.group}: ${g.items.join(", ")}`),
    caption: "every tool i reach for, in one very full screen",
    tags: ["#stackcheck", "#genai", "#mlops"],
  });

  core.push({
    id: "certifications",
    type: "certs",
    section: "certifications",
    music: { style: "chip", seed: 4, name: "level up" },
    tone: 0,
    title: "receipts",
    certs: certifications.map((c) => ({ slug: c.slug, name: c.name, issuer: c.issuer })),
    caption: "certified. officially. with pdfs.",
    tags: ["#googlecloud", "#certified"],
  });

  core.push({
    id: "education",
    type: "education",
    section: "education",
    music: { style: "bossa", seed: 5, name: "study hall" },
    tone: 0,
    title: "school arc",
    schools: education,
    details: education.map((s) => `${s.institution} — ${s.qualification} (${s.start}–${s.end}, ${s.detail})`),
    caption: "where the curiosity got its paperwork",
    tags: ["#bmsce", "#engineering"],
  });

  core.push({
    id: "outro",
    type: "outro",
    section: "the end",
    music: { style: "orchestra", seed: 6, name: "credits roll" },
    tone: 0,
    title: "you reached the end",
    subtitle: "of the internet (the harsh bafna part)",
    caption: "say hi, or swipe back up for a rewatch",
    tags: ["#hireme", "#letsbuild"],
  });

  // Photos are interleaved through the feed, like a real For You page. Each
  // gets a different scene: a music box, a sunset beat, a dream, a nocturne,
  // a score and an ambient pad, with seeds chosen so no two share a key.
  const PHOTO_MUSIC = [
    { style: "musicbox", seed: 101, name: "music box" },
    { style: "sunset", seed: 102, name: "golden hour" },
    { style: "dream", seed: 103, name: "daydream" },
    { style: "nocturne", seed: 104, name: "nocturne" },
    { style: "cinematic", seed: 105, name: "opening credits" },
    { style: "ambient", seed: 107, name: "slow light" },
  ];
  const photos = photography.photos.map((ph, i) => ({
    id: `photo-${i + 1}`,
    type: "photo",
    section: "photography",
    music: PHOTO_MUSIC[i] || { style: "ambient", seed: 120 + i, name: `${ph.title} (ambient)` },
    tone: 0,
    title: ph.title,
    photo: ph,
    portrait: ph.height >= ph.width,
    caption: `${ph.title} — shot by ${profile.name.split(" ")[0].toLowerCase()}`,
    tags: ["#photography", "#" + ph.title.replace(/\s+/g, "")],
  }));
  const slots = [
    "about",
    `job-${slugify(experience[experience.length - 1].company)}`,
    `project-${projects[1]?.slug}`,
    `project-${projects[3]?.slug}`,
    "skills",
    "certifications",
  ];
  const feed = [];
  for (const reel of core) {
    feed.push(reel);
    const at = slots.indexOf(reel.id);
    if (at >= 0 && photos[at]) feed.push(photos[at]);
  }
  // Any photos without a slot go before the outro.
  photos.slice(slots.length).forEach((ph) => feed.splice(feed.length - 1, 0, ph));
  return feed;
}

export const reels = buildReels();
