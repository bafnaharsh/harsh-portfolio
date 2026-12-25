import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "../lib/router";
import { useNavigate } from "../lib/routing";
import {
  ArrowBackRoundedIcon,
  ChatBubbleOutlineRoundedIcon,
  ChatGPTIcon,
  ClaudeIcon,
  CloseRoundedIcon,
  EmailRoundedIcon,
  FavoriteBorderRoundedIcon,
  FavoriteRoundedIcon,
  GitHubIcon,
  KeyboardArrowDownRoundedIcon,
  KeyboardArrowUpRoundedIcon,
  LinkedInIcon,
  MoreHorizRoundedIcon,
  MusicNoteRoundedIcon,
  SendRoundedIcon,
  VolumeOffRoundedIcon,
  VolumeUpRoundedIcon,
} from "./Icons";
import { reels } from "../data/reels";
import { portfolio, SITE_URL } from "../data/portfolio";
import { askClaudeUrl, askChatGptUrl } from "../lib/askAi";
import { useHydrated } from "../hooks/useHydrated";
import { useClientStore } from "../hooks/useClientStore";
import { useFocusTrap } from "../hooks/useFocusTrap";
import Photo from "./Photo";
import * as audio from "../lib/reelAudio";
import "../styles/Reels.css";

const { profile, links } = portfolio;
const HANDLE = profile.name.toLowerCase().replace(/\s+/g, "");
const LIKES_KEY = "reels:likes";
// A reel's loop is pure and deterministic, so work them all out once.
const reelThemes = reels.map((r) => audio.themeFor(r.music));
const BROWSE_KEY = "reels:browse";

// --- small helpers ---------------------------------------------------------

// Per-element stagger: style={stagger(n)} sets --i, which Reels.css turns
// into an animation-delay once the reel is the active one.
const stagger = (i) => ({ "--i": i });

const formatStat = (stat, value) => {
  const n = stat.decimals ? value.toFixed(stat.decimals) : Math.round(value);
  const shown = stat.grouped ? Number(n).toLocaleString("en-US") : String(n);
  return `${stat.prefix}${shown}${stat.unit}`;
};

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

const PHOTO_WIDTHS = [{ when: "(max-width: 768px)", width: "100vw" }, { width: "480px" }];

// What the "comments" sheet lists for a reel: its bullets, or the closest thing.
const commentsFor = (reel) => {
  if (reel.details?.length) {
    const comments = reel.details.map((text) => ({ text }));
    if (reel.certificateSlug) {
      comments.push({ text: "the internship certificate is here", to: `/certificate/${reel.certificateSlug}` });
    }
    return comments;
  }
  if (reel.certs) return reel.certs.map((c) => ({ text: `${c.name} · ${c.issuer}`, to: `/certificate/${c.slug}` }));
  if (reel.lines) return reel.lines.map((text) => ({ text }));
  return [{ text: reel.caption }];
};

// Browser-only state read through useClientStore: the server snapshot (motion
// allowed, nothing liked, muted) is what the pre-render and the first render
// use, so the markup never mismatches.
const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (onChange) => {
  if (typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};
const getReduce = () => typeof window.matchMedia === "function" && window.matchMedia(REDUCE_QUERY).matches;
const getReduceServer = () => false;

const NO_LIKES = {};
const getNoLikes = () => NO_LIKES;
let likesCache = null;
const likeListeners = new Set();
const readLikes = () => {
  if (likesCache) return likesCache;
  try {
    likesCache = JSON.parse(localStorage.getItem(LIKES_KEY) || "{}") || {};
  } catch {
    likesCache = {}; // private mode or blocked storage: likes just don't persist
  }
  return likesCache;
};
const subscribeLikes = (onChange) => {
  likeListeners.add(onChange);
  // Another tab liked something: re-read storage on the next snapshot.
  const onStorage = (e) => {
    if (e.key !== LIKES_KEY) return;
    likesCache = null;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    likeListeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
};
const setLike = (id, force) => {
  const prev = readLikes();
  likesCache = { ...prev, [id]: force ?? !prev[id] };
  try {
    localStorage.setItem(LIKES_KEY, JSON.stringify(likesCache));
  } catch {
    /* ignore */
  }
  likeListeners.forEach((l) => l());
};

// The headline number of a reel. Renders the final value (that is what the
// pre-rendered HTML and a no-JS visitor see), then counts up from 0 each
// time the reel becomes active.
function CountUp({ stat, active, reduced }) {
  const [animated, setAnimated] = useState(null);
  useEffect(() => {
    if (!active || reduced) return undefined;
    let frame = 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1100);
      setAnimated(stat.value * easeOutCubic(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setAnimated(null);
    };
  }, [active, reduced, stat.value]);
  // While the reel is active the number starts at 0 (so a revisit never flashes
  // the end result first); otherwise the final value is what shows.
  const value = active && !reduced ? animated ?? 0 : stat.value;
  return (
    <div className="ig-stat anim anim--pop" style={stagger(2)}>
      <span className="ig-stat-value">{formatStat(stat, value)}</span>
      <span className="ig-stat-label">{stat.label}</span>
    </div>
  );
}

const Avatar = ({ size = 40, ring = true, className = "" }) => (
  <span className={`ig-avatar${ring ? " ig-avatar--ring" : ""} ${className}`} style={{ "--size": `${size}px` }} aria-hidden="true">
    <img src="/icon.svg" alt="" width={size} height={size} />
  </span>
);

// --- one reel's main content, by type --------------------------------------

function Stage({ reel, active, reduced, onWatchAgain }) {
  switch (reel.type) {
    case "intro":
      return (
        <div className="ig-stage ig-stage--center">
          <Avatar size={112} className="anim anim--drop" />
          <h1 className="ig-h1 anim anim--rise" style={stagger(2)}>{reel.title}</h1>
          <div className="ig-lead anim anim--rise" style={stagger(3)}>{reel.subtitle}</div>
          <div className="ig-pill anim anim--pop" style={stagger(4)}>📍 {reel.location}</div>
          <div className="ig-swipe anim anim--rise" style={stagger(8)} aria-hidden="true">
            <KeyboardArrowUpRoundedIcon fontSize={26} />
            swipe up
          </div>
        </div>
      );
    case "about":
      return (
        <div className="ig-stage ig-stage--center">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>{reel.title}</div>
          <p className="ig-quote anim anim--rise" style={stagger(1)}>{reel.lines[0]}</p>
          <p className="ig-body anim anim--rise" style={stagger(2)}>{reel.lines[1]}</p>
          <div className="ig-chips ig-chips--center">
            {reel.chips.map((c, i) => (
              <span key={c} className="ig-chip anim anim--pop" style={stagger(i + 3)}>{c}</span>
            ))}
          </div>
        </div>
      );
    case "job":
      return (
        <div className="ig-stage">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>experience</div>
          <h2 className="ig-h2 anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <div className="ig-lead anim anim--rise" style={stagger(1)}>{reel.subtitle}</div>
          <div className="ig-mono anim anim--rise" style={stagger(1)}>{reel.meta}</div>
          {reel.stat && <CountUp stat={reel.stat} active={active} reduced={reduced} />}
          <ul className="ig-comments" aria-label="Highlights">
            {reel.details.map((text, i) => (
              <li key={i} className="ig-comment anim anim--comment" style={stagger(i * 5 + 5)}>
                <Avatar size={26} ring={false} />
                <span>
                  <b>{HANDLE}</b> {text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "project":
      return (
        <div className="ig-stage">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>{reel.subtitle}</div>
          <h2 className="ig-h2 anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          {reel.stat && <CountUp stat={reel.stat} active={active} reduced={reduced} />}
          <p className="ig-body anim anim--rise" style={stagger(3)}>{reel.summary}</p>
          <div className="ig-chips">
            {reel.chips.map((c, i) => (
              <span key={c} className="ig-chip anim anim--pop" style={stagger(i + 4)}>{c}</span>
            ))}
          </div>
        </div>
      );
    case "skills":
      return (
        <div className="ig-stage ig-stage--flush">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>skills</div>
          <h2 className="ig-h2 anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <div className="ig-marquees">
            {reel.groups.map((g, i) => (
              <div key={g.group} className="ig-marquee anim anim--rise" style={stagger(i + 1)}>
                <div className="ig-marquee-label">{g.group}</div>
                <div className={`ig-marquee-track${i % 2 ? " ig-marquee-track--rev" : ""}`}>
                  {[0, 1].map((copy) => (
                    <div key={copy} className="ig-marquee-run" aria-hidden={copy === 1 ? "true" : undefined}>
                      {g.items.map((it) => (
                        <span key={it} className="ig-chip">{it}</span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case "certs":
      return (
        <div className="ig-stage">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>certifications</div>
          <h2 className="ig-h2 anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <div className="ig-certs">
            {reel.certs.map((c, i) => (
              <Link key={c.slug} to={`/certificate/${c.slug}`} className="ig-cert anim anim--flip" style={stagger(i + 1)}>
                <span className="ig-cert-name">{c.name}</span>
                <span className="ig-cert-issuer">{c.issuer}</span>
              </Link>
            ))}
          </div>
        </div>
      );
    case "education":
      return (
        <div className="ig-stage">
          <div className="ig-kicker anim anim--rise" style={stagger(0)}>education</div>
          <h2 className="ig-h2 anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <ol className="ig-timeline">
            {reel.schools.map((s, i) => (
              <li key={s.institution} className={`ig-school anim ${i % 2 ? "anim--from-right" : "anim--from-left"}`} style={stagger(i * 2 + 1)}>
                <div className="ig-mono">{s.start} — {s.end}</div>
                <div className="ig-school-name">{s.institution}</div>
                <div className="ig-school-detail">{s.qualification}</div>
                <div className="ig-school-detail ig-school-detail--dim">{s.detail} · {s.location}</div>
              </li>
            ))}
          </ol>
        </div>
      );
    case "photo":
      return null; // the photo is the background
    case "outro":
      return (
        <div className="ig-stage ig-stage--center">
          <Avatar size={88} className="anim anim--drop" />
          <h2 className="ig-h2 anim anim--rise" style={stagger(1)}>{reel.title}</h2>
          <div className="ig-lead anim anim--rise" style={stagger(2)}>{reel.subtitle}</div>
          <div className="ig-ctas">
            <a className="ig-cta ig-cta--solid anim anim--pop" style={stagger(4)} href={links.email}>
              <EmailRoundedIcon fontSize={18} /> say hi
            </a>
            <a className="ig-cta anim anim--pop" style={stagger(5)} href={links.linkedin} target="_blank" rel="noopener noreferrer">
              <LinkedInIcon fontSize={18} /> linkedin
            </a>
            <a className="ig-cta anim anim--pop" style={stagger(6)} href={links.github} target="_blank" rel="noopener noreferrer">
              <GitHubIcon fontSize={18} /> github
            </a>
            <a className="ig-cta anim anim--pop" style={stagger(7)} href={askClaudeUrl} target="_blank" rel="noopener noreferrer">
              <ClaudeIcon fontSize={18} /> ask claude
            </a>
            <a className="ig-cta anim anim--pop" style={stagger(8)} href={askChatGptUrl} target="_blank" rel="noopener noreferrer">
              <ChatGPTIcon fontSize={18} /> ask chatgpt
            </a>
          </div>
          <button type="button" className="ig-rewatch anim anim--rise" style={stagger(10)} onClick={onWatchAgain}>
            ↺ watch again
          </button>
        </div>
      );
    default:
      return null;
  }
}

// The like / comments / share / more column. Rendered inside each reel (the
// phone layout) and once beside the card for the active reel (desktop);
// Reels.css shows one or the other.
function Rail({ reel, index, liked, actions }) {
  const count = commentsFor(reel).length;
  return (
    <div className="ig-rail-items">
      <button type="button" className={`ig-action${liked ? " is-liked" : ""}`} aria-pressed={liked} aria-label="Like" onClick={() => setLike(reel.id)}>
        {liked ? <FavoriteRoundedIcon fontSize={28} /> : <FavoriteBorderRoundedIcon fontSize={28} />}
        <span>{liked ? "Liked" : "Like"}</span>
      </button>
      <button type="button" className="ig-action" aria-label={`${count} comments`} onClick={() => actions.openSheet({ kind: "comments", index })}>
        <ChatBubbleOutlineRoundedIcon fontSize={27} />
        <span>{count}</span>
      </button>
      <button type="button" className="ig-action" aria-label="Share" onClick={() => actions.share(reel)}>
        <SendRoundedIcon fontSize={27} />
        <span>Share</span>
      </button>
      <button type="button" className="ig-action" aria-label="More options" onClick={() => actions.openSheet({ kind: "more", index })}>
        <MoreHorizRoundedIcon fontSize={26} />
      </button>
      <span className="ig-audio-tile" aria-hidden="true">
        <img src="/icon.svg" alt="" width="22" height="22" />
      </span>
    </div>
  );
}

// One reel. Memoised: a like, a toast or a swipe re-renders the one or two
// reels it changes, not the whole feed. `actions` is one stable object.
const Reel = memo(function Reel({ reel, index, total, active, settled, liked, reduced, actions }) {
  return (
    <section
      id={reel.id}
      data-index={index}
      data-tone={reel.tone}
      className={`ig-reel ig-reel--${reel.type}${active ? " is-active" : ""}${settled ? " is-settled" : ""}`}
      aria-label={`${index + 1} of ${total}: ${reel.title}`}
      onPointerDown={actions.pointerDown}
      onPointerCancel={actions.cancelPendingTap}
      onPointerUp={(e) => actions.pointerUp(reel, e)}
    >
      <div className="ig-bg" aria-hidden="true">
        {reel.type === "photo" && !reel.portrait && (
          <div className="ig-photo-blur" style={{ backgroundImage: `url("${reel.photo.src.replace(/\.webp$/, "-64w.webp")}")` }} />
        )}
      </div>
      {reel.type === "photo" && (
        <Photo
          photo={reel.photo}
          widths={PHOTO_WIDTHS}
          className={`ig-photo${reel.portrait ? " ig-photo--cover" : ""}`}
          loading={index < 3 ? "eager" : "lazy"}
        />
      )}
      <Stage reel={reel} active={active} reduced={reduced} onWatchAgain={actions.watchAgain} />

      <div className="ig-overlay">
        <div className="ig-meta">
          <div className="ig-user">
            <Avatar size={34} />
            <span className="ig-handle">{HANDLE}</span>
            <span className="ig-sep" aria-hidden="true">•</span>
            <a className="ig-follow" href={links.linkedin} target="_blank" rel="noopener noreferrer">
              Follow
            </a>
          </div>
          <button type="button" className="ig-caption" onClick={() => actions.openSheet({ kind: "comments", index })}>
            <span className="ig-caption-text">{reel.caption}</span>{" "}
            <span className="ig-caption-tags">{reel.tags.join(" ")}</span>
            <span className="ig-caption-more"> more</span>
          </button>
          <div className="ig-audio">
            <MusicNoteRoundedIcon fontSize={13} />
            <span className="ig-audio-track">
              {[0, 1].map((copy) => {
                const t = reelThemes[index];
                return (
                  <span key={copy} aria-hidden={copy === 1 ? "true" : undefined}>
                    {HANDLE} · Original audio — {t.name} · {t.key} · {t.bpm} bpm ·{" "}
                  </span>
                );
              })}
            </span>
          </div>
        </div>
        <div className="ig-rail ig-rail--inside">
          <Rail reel={reel} index={index} liked={liked} actions={actions} />
        </div>
      </div>
      <div className="ig-progress" aria-hidden="true">
        <span />
      </div>
    </section>
  );
});

// "/" on a phone within 10 minutes of this stays on the portfolio. index.html
// reads it, and also writes it when a link to "/" is tapped.
const rememberBrowsing = () => {
  try {
    sessionStorage.setItem(BROWSE_KEY, String(Date.now()));
  } catch {
    /* private mode: a reload just opens the feed again */
  }
};

// True when this page load already shows the first reel as static HTML: the
// pre-rendered /reels, or the boot view of a phone that opened "/".
const BOOT_ID = "reels-boot-view";
const firstReelIsPainted = () =>
  typeof document !== "undefined" &&
  Boolean(document.getElementById(BOOT_ID) || document.querySelector('#root[data-prerendered="/reels"]'));

// --- the feed -------------------------------------------------------------

// `boot` renders the first reel only: the build puts that markup in index.html
// so a phone opening "/" sees it at once (see scripts/prerender.mjs).
const Reels = ({ boot = false }) => {
  const navigate = useNavigate();
  const feedRef = useRef(null);
  // Tap bookkeeping: a single tap mutes/unmutes (after a short wait, in case it
  // is the first half of a double-tap), a double-tap likes.
  const tapRef = useRef({ t: 0, timer: 0, down: null, chain: 0 });
  // Set when a gesture is the one that unlocks sound (value: when). That same
  // tap/click/key must not also count as "mute". It is a flag, not a time
  // window, because creating the AudioContext can block for hundreds of ms on a
  // cold audio device, and it is cleared by the next gesture once sound is on.
  const unlockGesture = useRef(0);
  const heartId = useRef(0);
  const [active, setActive] = useState(0);
  const [hearts, setHearts] = useState([]);
  const [sheet, setSheet] = useState(null); // { kind: "comments" | "more", index }
  const [toast, setToast] = useState(null); // { text, seq }
  const sheetOpen = sheet !== null;
  const sheetRef = useRef(null);
  useFocusTrap(sheetRef, sheetOpen);
  const sheetOpener = useRef(null);
  const openSheet = useCallback((next) => {
    sheetOpener.current = document.activeElement;
    setSheet(next);
  }, []);
  // Focus moves into the sheet, and back to whatever opened it once it closes.
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const opener = sheetOpener;
    sheetRef.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => opener.current?.focus?.({ preventScroll: true });
  }, [sheetOpen]);
  const [flash, setFlash] = useState(null); // { kind: "on" | "muted", seq }

  // Animations only switch on after hydration, so the pre-rendered HTML (and
  // a visitor without JavaScript) shows every reel's content statically.
  const live = useHydrated();
  const reduced = useClientStore(subscribeReduce, getReduce, getReduceServer);
  const likes = useClientStore(subscribeLikes, readLikes, getNoLikes);
  // "on" | "muted" | "blocked" (wanted, but the browser has not allowed sound yet)
  const sound = useClientStore(audio.subscribe, audio.soundState, audio.soundStateServer);
  const muted = sound === "muted";

  const total = reels.length;
  const current = reels[active];
  const theme = reelThemes[active];

  // The first reel was already on screen as static HTML: leave it be instead of
  // blanking it to replay its entrance. It animates normally on later visits.
  const [painted, setPainted] = useState(firstReelIsPainted);
  const settled = live && painted;
  useLayoutEffect(() => {
    document.getElementById(BOOT_ID)?.remove();
    document.getElementById("root")?.removeAttribute("data-prerendered");
  }, []);

  // Mount: lock the page behind the feed, which scrolls itself.
  useEffect(() => {
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const onVisibility = () => (document.hidden ? audio.suspend() : audio.resume());
    document.addEventListener("visibilitychange", onVisibility);
    // Sound is on by default, but browsers only allow it after a gesture: the
    // first tap, click or key press anywhere starts the music.
    const unlockEvents = ["pointerup", "touchend", "keydown", "click"];
    // Only a real gesture can start audio: Chrome does not count modifier-only
    // keys, Escape or Ctrl/Cmd/Alt shortcuts (Ctrl+C...) as user activation.
    const NOT_ACTIVATION = ["Control", "Shift", "Alt", "Meta", "Escape"];
    const onGesture = (event) => {
      if (!event.isTrusted || audio.soundState() !== "blocked") return;
      if (event.type === "keydown" && (event.ctrlKey || event.metaKey || event.altKey || NOT_ACTIVATION.includes(event.key))) return;
      unlockGesture.current = performance.now();
      audio.unlock();
    };
    // A fresh gesture that starts once sound is already on is an ordinary one.
    const onGestureStart = () => {
      if (audio.soundState() !== "blocked") unlockGesture.current = 0;
    };
    const startEvents = ["pointerdown", "keydown"];
    startEvents.forEach((t) => window.addEventListener(t, onGestureStart, { capture: true, passive: true }));
    unlockEvents.forEach((t) => window.addEventListener(t, onGesture, { capture: true, passive: true }));
    const tap = tapRef.current;
    return () => {
      root.style.overflow = prevOverflow;
      document.removeEventListener("visibilitychange", onVisibility);
      unlockEvents.forEach((t) => window.removeEventListener(t, onGesture, { capture: true }));
      startEvents.forEach((t) => window.removeEventListener(t, onGestureStart, { capture: true }));
      clearTimeout(tap.timer);
      audio.reset();
    };
  }, []);

  // Which reel is on screen.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const index = Number(e.target.dataset.index);
          setActive(index);
          if (index !== 0) setPainted(false);
        });
      },
      { root: feed, threshold: 0.6 }
    );
    feed.querySelectorAll(".ig-reel").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Each reel has its own loop; the engine remembers it while muted.
  useEffect(() => {
    audio.play(reels[active].music);
  }, [active]);

  // Deep links: App.jsx scrolls /reels#<id> to that reel (it scrolls any #id into
  // view); here the URL just follows the active reel.
  const leftFirstReel = useRef(false);
  useEffect(() => {
    if (!live) return;
    if (active !== 0) leftFirstReel.current = true;
    // Until the observer has caught up with a deep link, reel 0 is only the default.
    if (active === 0 && !leftFirstReel.current && window.location.hash) return;
    const hash = active === 0 ? "" : `#${reels[active].id}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${hash}`);
    }
  }, [active, live]);

  const heading = useRef({ index: 0, at: -Infinity });
  const goTo = useCallback(
    (index) => {
      const feed = feedRef.current;
      if (!feed) return;
      const i = Math.max(0, Math.min(total - 1, index));
      heading.current = { index: i, at: performance.now() };
      feed.scrollTo({ top: i * feed.clientHeight, behavior: reduced ? "auto" : "smooth" });
    },
    [reduced, total]
  );
  // Quick presses add up: while the feed is still on its way, the next step
  // counts from the reel it is heading for, not from the one going past.
  const step = useCallback(
    (by) => {
      const { index, at } = heading.current;
      goTo((performance.now() - at < 600 ? index : active) + by);
    },
    [active, goTo]
  );

  // A toast hides itself 1.6s after the latest one was shown.
  const showToast = (text) => setToast((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 1600);
    return () => clearTimeout(timer);
  }, [toast]);

  // The big speaker that flashes in the middle after a tap, like Instagram.
  useEffect(() => {
    if (!flash) return undefined;
    const timer = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(timer);
  }, [flash]);

  const toggleMute = useCallback(() => {
    if (audio.soundState() === "unsupported") return;
    // The gesture that just unlocked sound is not also a request to mute it
    // (the 4s expiry only guards against a flag that nothing consumed).
    if (unlockGesture.current && performance.now() - unlockGesture.current < 4000) {
      unlockGesture.current = 0;
      setFlash((p) => ({ kind: "on", seq: (p?.seq ?? 0) + 1 }));
      return;
    }
    unlockGesture.current = 0;
    const nextMuted = audio.soundState() !== "muted";
    audio.setMuted(nextMuted);
    setFlash((p) => ({ kind: nextMuted ? "muted" : "on", seq: (p?.seq ?? 0) + 1 }));
  }, []);

  const burst = (x, y) => {
    const key = ++heartId.current;
    setHearts((h) => [...h, { key, x, y }]);
    setTimeout(() => setHearts((h) => h.filter((it) => it.key !== key)), 900);
  };

  // Double-tap (touch) or double-click (mouse) anywhere on a reel likes it.
  const onDoubleLike = (reel, clientX, clientY) => {
    const box = feedRef.current?.getBoundingClientRect();
    if (box) burst(clientX - box.left, clientY - box.top);
    setLike(reel.id, true);
  };
  const cancelPendingTap = () => {
    clearTimeout(tapRef.current.timer);
    tapRef.current.timer = 0;
  };
  const onReelPointerDown = (e) => {
    tapRef.current.down = { x: e.clientX, y: e.clientY };
  };
  const onReelPointerUp = (reel, e) => {
    if (e.target.closest("a, button")) return; // the caption, rail and links keep their own taps
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const tap = tapRef.current;
    const down = tap.down;
    tap.down = null;
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return; // a drag, not a tap
    const now = performance.now();
    // A second tap, or any tap right after a double-tap (a triple tap, five
    // quick taps), is a like; only a lone tap is a mute.
    if ((tap.timer && now - tap.t < 300) || now - tap.chain < 400) {
      clearTimeout(tap.timer);
      tap.timer = 0;
      tap.chain = now;
      onDoubleLike(reel, e.clientX, e.clientY);
      return;
    }
    tap.t = now;
    clearTimeout(tap.timer);
    tap.timer = setTimeout(() => {
      tap.timer = 0;
      toggleMute();
    }, 280);
  };

  const share = async (reel) => {
    const url = `${SITE_URL}/reels#${reel.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${reel.title} — ${profile.name}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast("Link copied");
    } catch (error) {
      if (error?.name !== "AbortError") showToast("Couldn't copy link");
    }
  };

  // Keyboard: ↑/↓ (or k/j, PageUp/PageDown, Space) move, Home/End jump, l likes,
  // c opens comments, m toggles sound, Esc closes a sheet or leaves the feed.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea, select")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        if (sheet) setSheet(null);
        else {
          rememberBrowsing();
          navigate("/");
        }
        return;
      }
      if (sheet) return;
      if (e.key === " " && e.target.closest?.("button")) return; // Space presses it
      const key = e.key === " " ? (e.shiftKey ? "PageUp" : "PageDown") : e.key.length === 1 ? e.key.toLowerCase() : e.key;
      // A held key moves on reel by reel; separate presses are all counted.
      const move = (by) => {
        e.preventDefault();
        if (e.repeat) goTo(active + by);
        else step(by);
      };
      if (["ArrowDown", "PageDown", "j"].includes(key)) move(1);
      else if (["ArrowUp", "PageUp", "k"].includes(key)) move(-1);
      else if (key === "Home" || key === "End") {
        e.preventDefault();
        goTo(key === "Home" ? 0 : total - 1);
      } else if (e.repeat) return;
      else if (key === "l") setLike(reels[active].id);
      else if (key === "c") openSheet({ kind: "comments", index: active });
      else if (key === "m") toggleMute();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, goTo, navigate, openSheet, sheet, step, toggleMute, total]);

  // The sheet closes when its top edge is pulled down, as its handle suggests.
  const pullFrom = useRef(null); // where the finger started
  const pullSheet = (y) => {
    sheetRef.current.style.transform = y > 0 ? `translateY(${y}px)` : "";
  };
  const sheetPull = {
    onPointerDown: (e) => {
      if (e.target.closest("button")) return;
      pullFrom.current = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (pullFrom.current !== null) pullSheet(e.clientY - pullFrom.current);
    },
    onPointerUp: (e) => {
      if (pullFrom.current === null) return;
      const far = e.clientY - pullFrom.current > 80;
      pullFrom.current = null;
      if (far) setSheet(null);
      else pullSheet(0);
    },
    onPointerCancel: () => {
      pullFrom.current = null;
      pullSheet(0);
    },
  };

  const sheetReel = sheet ? reels[sheet.index] : null;
  // The handlers the reels call, behind one object that never changes, so
  // passing it down does not defeat Reel's memo. It always runs the latest ones.
  const latest = useRef({});
  useLayoutEffect(() => {
    latest.current = { openSheet, share, pointerUp: onReelPointerUp, watchAgain: () => goTo(0) };
  });
  const [actions] = useState(() => ({
    pointerDown: onReelPointerDown,
    cancelPendingTap,
    openSheet: (next) => latest.current.openSheet(next),
    share: (reel) => latest.current.share(reel),
    pointerUp: (reel, e) => latest.current.pointerUp(reel, e),
    watchAgain: () => latest.current.watchAgain(),
  }));
  return (
    <div className={`ig${live ? " ig--live" : ""}`}>
      {/* Ahead of the feed, so that Tab gets here without passing every reel. */}
      <div className="ig-arrows" inert={sheetOpen}>
        <button type="button" className="ig-btn ig-btn--solid" aria-label="Previous reel" onClick={() => step(-1)} disabled={active === 0}>
          <KeyboardArrowUpRoundedIcon fontSize={28} />
        </button>
        <button type="button" className="ig-btn ig-btn--solid" aria-label="Next reel" onClick={() => step(1)} disabled={active === total - 1}>
          <KeyboardArrowDownRoundedIcon fontSize={28} />
        </button>
      </div>
      <div className="ig-shell">
        <div className="ig-rail ig-rail--outside" inert={sheetOpen}>
          <Rail reel={current} index={active} liked={!!likes[current.id]} actions={actions} />
        </div>
        <div className="ig-card">
          <div className="ig-top" inert={sheetOpen}>
            <Link
              to="/"
              className="ig-back"
              aria-label="Back to the portfolio"
            >
              <ArrowBackRoundedIcon fontSize={22} />
              <span>Portfolio</span>
            </Link>
            <div className="ig-top-right">
              {live && sound === "blocked" && <span className="ig-sound-hint" aria-hidden="true">tap for sound</span>}
              {sound !== "unsupported" && <button
                type="button"
                className="ig-btn ig-sound"
                aria-pressed={!muted}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
                onClick={toggleMute}
              >
                {muted ? <VolumeOffRoundedIcon fontSize={22} /> : <VolumeUpRoundedIcon fontSize={22} />}
              </button>}
            </div>
          </div>

          <div className="ig-feed" ref={feedRef} inert={sheetOpen} onScroll={cancelPendingTap} aria-label={`${profile.name}, as reels`}>
            {(boot ? reels.slice(0, 1) : reels).map((reel, i) => (
              <Reel
                key={reel.id}
                reel={reel}
                index={i}
                total={total}
                active={i === active}
                settled={settled && i === 0}
                liked={!!likes[reel.id]}
                reduced={reduced}
                actions={actions}
              />
            ))}
          </div>

          {hearts.map((h) => (
            <span key={h.key} className="ig-heart-burst" style={{ left: h.x, top: h.y }} aria-hidden="true">
              <FavoriteRoundedIcon fontSize={110} />
            </span>
          ))}
          {flash && (
            <span key={flash.seq} className="ig-flash" aria-hidden="true">
              {flash.kind === "muted" ? <VolumeOffRoundedIcon fontSize={44} /> : <VolumeUpRoundedIcon fontSize={44} />}
            </span>
          )}
          {toast && <div key={toast.seq} className="ig-toast" role="status">{toast.text}</div>}

          {sheetReel && (
            <div className="ig-sheet-backdrop" onClick={() => setSheet(null)}>
              <div
                ref={sheetRef}
                className="ig-sheet"
                role="dialog"
                aria-modal="true"
                aria-label={sheet.kind === "comments" ? `Comments on ${sheetReel.title}` : "More options"}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="ig-sheet-head" {...sheetPull}>
                  <span className="ig-sheet-grab" aria-hidden="true" />
                  <span>{sheet.kind === "comments" ? "Comments" : "More"}</span>
                  <button type="button" className="ig-btn ig-btn--flat" aria-label="Close" onClick={() => setSheet(null)}>
                    <CloseRoundedIcon fontSize={22} />
                  </button>
                </div>
                {sheet.kind === "comments" ? (
                  <div className="ig-sheet-body">
                    <div className="ig-sheet-pinned">
                      <Avatar size={32} ring={false} />
                      <span>
                        <b>{HANDLE}</b> <span className="ig-sheet-title">{sheetReel.title}</span> · {sheetReel.section}
                      </span>
                    </div>
                    {commentsFor(sheetReel).map((c, k) =>
                      c.to ? (
                        <Link key={k} to={c.to} className="ig-sheet-comment" style={stagger(k)}>
                          <Avatar size={32} ring={false} />
                          <span>
                            <b>{HANDLE}</b> {c.text} <span className="ig-link">open →</span>
                          </span>
                        </Link>
                      ) : (
                        <div key={k} className="ig-sheet-comment" style={stagger(k)}>
                          <Avatar size={32} ring={false} />
                          <span>
                            <b>{HANDLE}</b> {c.text}
                          </span>
                        </div>
                      )
                    )}

                    <div className="ig-sheet-foot">
                      <a href={askClaudeUrl} target="_blank" rel="noopener noreferrer"><ClaudeIcon fontSize={16} /> Ask Claude about this</a>
                      <a href={askChatGptUrl} target="_blank" rel="noopener noreferrer"><ChatGPTIcon fontSize={16} /> Ask ChatGPT</a>
                    </div>
                  </div>
                ) : (
                  <div className="ig-sheet-body ig-sheet-body--menu">
                    <button type="button" onClick={() => { share(sheetReel); setSheet(null); }}><SendRoundedIcon fontSize={20} /> Share this reel</button>
                    <Link to="/">Open the full portfolio</Link>
                    <Link to="/resume">Resume</Link>
                    <a href={links.linkedin} target="_blank" rel="noopener noreferrer"><LinkedInIcon fontSize={20} /> LinkedIn</a>
                    <a href={links.github} target="_blank" rel="noopener noreferrer"><GitHubIcon fontSize={20} /> GitHub</a>
                    <a href={askClaudeUrl} target="_blank" rel="noopener noreferrer"><ClaudeIcon fontSize={20} /> Ask Claude about me</a>
                    <a href={askChatGptUrl} target="_blank" rel="noopener noreferrer"><ChatGPTIcon fontSize={20} /> Ask ChatGPT about me</a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="ig-keys" aria-hidden="true">
        {active + 1} / {total} · ↑↓ scroll · click to mute · double-click to like · c comments · esc exit
      </div>
      {/* Screen readers: the current reel's title and its sound. */}
      <span className="ig-visually-hidden" aria-live="polite">
        {current.title}. {sound === "unsupported" ? "Sound is not available in this browser." : muted ? "Sound off." : sound === "blocked" ? "Sound on, starts after your first tap." : `Playing ${theme.name}.`}
      </span>
    </div>
  );
};

export default Reels;
