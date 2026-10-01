import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowBackRoundedIcon,
  ChatBubbleRoundedIcon,
  ChatGPTIcon,
  ClaudeIcon,
  CloseRoundedIcon,
  EmailRoundedIcon,
  FavoriteRoundedIcon,
  GitHubIcon,
  KeyboardArrowDownRoundedIcon,
  KeyboardArrowUpRoundedIcon,
  LinkedInIcon,
  MusicNoteRoundedIcon,
  ShareRoundedIcon,
} from "./Icons";
import { reels } from "../data/reels";
import { portfolio, SITE_URL } from "../data/portfolio";
import { askClaudeUrl, askChatGptUrl } from "../lib/askAi";
import { useHydrated } from "../hooks/useHydrated";
import "../styles/Reels.css";

const { profile, links } = portfolio;
const HANDLE = "@" + profile.name.toLowerCase().replace(/\s+/g, "");
const LIKES_KEY = "reels:likes";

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

// Browser-only state read through useSyncExternalStore: the server snapshot
// (motion allowed, nothing liked) is what the pre-render and the hydration
// pass use, so the markup never mismatches; React re-renders right after.
const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (onChange) => {
  if (typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(REDUCE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};
const getReduce = () => typeof window.matchMedia === "function" && window.matchMedia(REDUCE_QUERY).matches;
const getReduceServer = () => false;

// Likes live in localStorage, behind a tiny store.
const NO_LIKES = {};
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
  return () => likeListeners.delete(onChange);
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
  // Only animation frames set this; outside the count-up the final value shows.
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
    return () => cancelAnimationFrame(frame);
  }, [active, reduced, stat.value]);
  const value = active && !reduced && animated != null ? animated : stat.value;
  return (
    <div className="reel-stat anim anim--pop" style={stagger(1)}>
      <span className="reel-stat-value">{formatStat(stat, value)}</span>
      <span className="reel-stat-label">{stat.label}</span>
    </div>
  );
}

const photoSrcSet = (photo) =>
  [
    ...(photo.variants || []).map((w) => `${photo.src.replace(/\.webp$/, `-${w}w.webp`)} ${w}w`),
    `${photo.src} ${photo.width}w`,
  ].join(", ");

// --- one reel's main content, by type --------------------------------------

function ReelStage({ reel, active, reduced, onWatchAgain }) {
  switch (reel.type) {
    case "intro":
      return (
        <div className="reel-stage reel-stage--center">
          <img className="reel-intro-blob anim anim--drop" style={stagger(0)} src="/icon.svg" alt="" width="96" height="96" />
          <h1 className="reel-intro-name" aria-label={reel.title}>
            {/* Letters animate one by one, but each word stays on one line. */}
            {reel.title.split(" ").map((word, w, words) => {
              const offset = words.slice(0, w).join(" ").length + (w ? 1 : 0);
              return (
                <React.Fragment key={w}>
                  {w > 0 && " "}
                  <span className="reel-intro-word" aria-hidden="true">
                    {word.split("").map((ch, i) => (
                      <span key={i} className="anim anim--letter" style={stagger(offset + i + 2)}>
                        {ch}
                      </span>
                    ))}
                  </span>
                </React.Fragment>
              );
            })}
          </h1>
          <div className="reel-sub anim anim--rise" style={stagger(16)}>{reel.subtitle}</div>
          <div className="reel-swipe-hint anim anim--rise" style={stagger(20)} aria-hidden="true">
            <KeyboardArrowUpRoundedIcon fontSize={28} />
            <span>swipe up</span>
          </div>
        </div>
      );
    case "about":
      return (
        <div className="reel-stage">
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          {reel.lines.map((line, i) => (
            <div key={i} className="reel-line anim anim--rise" style={stagger(i + 1)}>{line}</div>
          ))}
          <div className="reel-chips">
            {reel.chips.map((c, i) => (
              <span key={c} className="reel-chip anim anim--pop" style={stagger(i + 4)}>{c}</span>
            ))}
          </div>
        </div>
      );
    case "job":
      return (
        <div className="reel-stage">
          <div className="reel-kicker anim anim--rise" style={stagger(0)}>now playing · experience</div>
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <a className="reel-sub reel-sub--link anim anim--rise" style={stagger(1)} href={reel.link} target="_blank" rel="noopener noreferrer">
            {reel.subtitle}
          </a>
          <div className="reel-meta anim anim--rise" style={stagger(2)}>{reel.meta}</div>
          {reel.stat && <CountUp stat={reel.stat} active={active} reduced={reduced} />}
          {/* The bullets arrive like live comments. */}
          <div className="reel-comments" aria-label="Highlights">
            {reel.comments.map((c, i) => (
              <div key={i} className="reel-comment anim anim--comment" style={stagger(i * 6 + 6)}>
                <span className="reel-comment-avatar" aria-hidden="true">h</span>
                <span className="reel-comment-body">
                  <span className="reel-comment-handle">{HANDLE}</span>
                  {c}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    case "project":
      return (
        <div className="reel-stage">
          <div className="reel-kicker anim anim--rise" style={stagger(0)}>{reel.subtitle}</div>
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          {reel.stat && <CountUp stat={reel.stat} active={active} reduced={reduced} />}
          <div className="reel-line anim anim--rise" style={stagger(3)}>{reel.summary}</div>
          <div className="reel-chips">
            {reel.chips.map((c, i) => (
              <span key={c} className="reel-chip anim anim--pop" style={stagger(i + 5)}>{c}</span>
            ))}
          </div>
        </div>
      );
    case "skills":
      return (
        <div className="reel-stage reel-stage--wide">
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          {reel.groups.map((g, i) => (
            <div key={g.group} className="reel-marquee anim anim--rise" style={stagger(i + 1)}>
              <div className="reel-marquee-label">{g.group}</div>
              <div className={`reel-marquee-track${i % 2 ? " reel-marquee-track--rev" : ""}`}>
                {[0, 1].map((copy) => (
                  <div key={copy} className="reel-marquee-run" aria-hidden={copy === 1 ? "true" : undefined}>
                    {g.items.map((it) => (
                      <span key={it} className="reel-chip">{it}</span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    case "certs":
      return (
        <div className="reel-stage">
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          <div className="reel-certs">
            {reel.certs.map((c, i) => (
              <Link key={c.slug} to={`/certificate/${c.slug}`} className="reel-cert anim anim--flip" style={stagger(i + 1)}>
                <span className="reel-cert-name">{c.name}</span>
                <span className="reel-cert-issuer">{c.issuer}</span>
              </Link>
            ))}
          </div>
        </div>
      );
    case "education":
      return (
        <div className="reel-stage">
          <h2 className="reel-title anim anim--rise" style={stagger(0)}>{reel.title}</h2>
          {reel.schools.map((s, i) => (
            <div key={s.institution} className={`reel-school anim ${i % 2 ? "anim--from-right" : "anim--from-left"}`} style={stagger(i * 2 + 1)}>
              <div className="reel-school-years">{s.start} — {s.end}</div>
              <div className="reel-school-name">{s.institution}</div>
              <div className="reel-school-detail">{s.qualification}</div>
              <div className="reel-school-detail">{s.detail} · {s.location}</div>
            </div>
          ))}
        </div>
      );
    case "photo":
      return (
        <div className="reel-stage reel-stage--photo">
          <img
            className="reel-photo"
            src={reel.photo.src}
            srcSet={photoSrcSet(reel.photo)}
            sizes="(max-width: 600px) 100vw, 440px"
            width={reel.photo.width}
            height={reel.photo.height}
            alt={reel.photo.title}
            loading="lazy"
            decoding="async"
          />
        </div>
      );
    case "outro":
      return (
        <div className="reel-stage reel-stage--center">
          <img className="reel-intro-blob reel-intro-blob--wave anim anim--drop" style={stagger(0)} src="/icon.svg" alt="" width="80" height="80" />
          <h2 className="reel-title anim anim--rise" style={stagger(1)}>{reel.title}</h2>
          <div className="reel-sub anim anim--rise" style={stagger(2)}>{reel.subtitle}</div>
          <div className="reel-outro-links">
            <a className="reel-cta anim anim--pop" style={stagger(4)} href={links.email}>
              <EmailRoundedIcon fontSize={18} /> say hi
            </a>
            <a className="reel-cta anim anim--pop" style={stagger(5)} href={links.linkedin} target="_blank" rel="noopener noreferrer">
              <LinkedInIcon fontSize={18} /> linkedin
            </a>
            <a className="reel-cta anim anim--pop" style={stagger(6)} href={links.github} target="_blank" rel="noopener noreferrer">
              <GitHubIcon fontSize={18} /> github
            </a>
            <a className="reel-cta anim anim--pop" style={stagger(7)} href={askClaudeUrl} target="_blank" rel="noopener noreferrer">
              <ClaudeIcon fontSize={18} /> ask claude
            </a>
            <a className="reel-cta anim anim--pop" style={stagger(8)} href={askChatGptUrl} target="_blank" rel="noopener noreferrer">
              <ChatGPTIcon fontSize={18} /> ask chatgpt
            </a>
          </div>
          <button type="button" className="reel-rewatch anim anim--rise" style={stagger(10)} onClick={onWatchAgain}>
            ↺ watch again
          </button>
        </div>
      );
    default:
      return null;
  }
}

// --- the feed -------------------------------------------------------------

const Reels = () => {
  const navigate = useNavigate();
  const feedRef = useRef(null);
  const lastTapRef = useRef({ t: 0, x: 0, y: 0 });
  const toastTimer = useRef(0);
  const heartId = useRef(0);
  const [active, setActive] = useState(0);
  // Animations only switch on after hydration, so the pre-rendered HTML (and
  // a visitor without JavaScript) shows every reel's content statically.
  const live = useHydrated();
  const reduced = useSyncExternalStore(subscribeReduce, getReduce, getReduceServer);
  const likes = useSyncExternalStore(subscribeLikes, readLikes, () => NO_LIKES);
  const [hearts, setHearts] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState("");

  const total = reels.length;
  const current = reels[active];

  // Lock the page behind the feed (the feed is its own scroller).
  useEffect(() => {
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const timer = toastTimer;
    return () => {
      root.style.overflow = prevOverflow;
      clearTimeout(timer.current);
    };
  }, []);

  // Which reel is on screen.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(Number(e.target.dataset.index));
        });
      },
      { root: feed, threshold: 0.6 }
    );
    feed.querySelectorAll(".reel").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Deep links: /reels#project-... opens on that reel; the URL follows along.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const el = id && document.getElementById(id);
    if (el && feedRef.current) feedRef.current.scrollTop = el.offsetTop;
  }, []);
  useEffect(() => {
    if (!live) return;
    const hash = active === 0 ? "" : `#${reels[active].id}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${hash}`);
    }
  }, [active, live]);

  const goTo = useCallback(
    (index) => {
      const feed = feedRef.current;
      if (!feed) return;
      const i = Math.max(0, Math.min(total - 1, index));
      feed.scrollTo({ top: i * feed.clientHeight, behavior: reduced ? "auto" : "smooth" });
    },
    [reduced, total]
  );

  const showToast = (text) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 1600);
  };

  const like = setLike;

  const burst = (x, y) => {
    const key = ++heartId.current;
    setHearts((h) => [...h, { key, x, y }]);
    setTimeout(() => setHearts((h) => h.filter((it) => it.key !== key)), 900);
  };

  // Double-tap (touch) or double-click (mouse) anywhere on a reel likes it.
  const onDoubleLike = (reel, clientX, clientY) => {
    const box = feedRef.current?.getBoundingClientRect();
    if (box) burst(clientX - box.left, clientY - box.top);
    like(reel.id, true);
  };
  const onPointerUp = (reel) => (e) => {
    if (e.pointerType !== "touch") return;
    const now = performance.now();
    const last = lastTapRef.current;
    if (now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) {
      onDoubleLike(reel, e.clientX, e.clientY);
      lastTapRef.current = { t: 0, x: 0, y: 0 };
    } else {
      lastTapRef.current = { t: now, x: e.clientX, y: e.clientY };
    }
  };

  const share = async (reel) => {
    const url = `${SITE_URL}/reels#${reel.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${reel.title} — ${profile.name}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast("link copied");
    } catch {
      /* share sheet dismissed */
    }
  };

  // Keyboard: ↑/↓ (or k/j, PageUp/PageDown) move, l likes, d opens details,
  // Esc closes the sheet or leaves the feed.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea, select")) return;
      if (e.key === "Escape") {
        if (sheet != null) setSheet(null);
        else navigate("/");
        return;
      }
      if (sheet != null) return;
      if (["ArrowDown", "PageDown", "j"].includes(e.key)) {
        e.preventDefault();
        goTo(active + 1);
      } else if (["ArrowUp", "PageUp", "k"].includes(e.key)) {
        e.preventDefault();
        goTo(active - 1);
      } else if (e.key === "l") {
        like(reels[active].id);
      } else if (e.key === "d") {
        setSheet(active);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, goTo, like, navigate, sheet]);

  const sheetReel = sheet != null ? reels[sheet] : null;

  return (
    <div className={`reels${live ? " reels--live" : ""}`}>
      <div className="reels-phone">
        <div className="reels-top">
          <Link to="/" className="reels-icon-btn" aria-label="Back to the portfolio">
            <ArrowBackRoundedIcon fontSize={22} />
          </Link>
          <div className="reels-tabs" aria-hidden="true">
            <span className="reels-tab">following</span>
            <span className="reels-tab reels-tab--on">for you</span>
          </div>
          <span className="reels-count" aria-live="polite">
            {active + 1}/{total}
          </span>
        </div>
        <div className="reels-progress" aria-hidden="true">
          {reels.map((r, i) => (
            <span key={r.id} className={`reels-progress-seg${i < active ? " is-done" : ""}${i === active ? " is-now" : ""}`} />
          ))}
        </div>

        <div className="reels-feed" ref={feedRef} aria-label={`${profile.name}, as reels`}>
          {reels.map((reel, i) => (
            <section
              key={reel.id}
              id={reel.id}
              data-index={i}
              className={`reel reel--${reel.type}${i === active ? " is-active" : ""}`}
              aria-label={`${i + 1} of ${total}: ${reel.title}`}
              onDoubleClick={(e) => onDoubleLike(reel, e.clientX, e.clientY)}
              onPointerUp={onPointerUp(reel)}
            >
              {reel.type === "photo" && (
                <div className="reel-photo-bg" style={{ backgroundImage: `url("${reel.photo.src.replace(/\.webp$/, "-480w.webp")}")` }} />
              )}
              <ReelStage reel={reel} active={i === active} reduced={reduced} onWatchAgain={() => goTo(0)} />

              <div className="reel-caption">
                <div className="reel-caption-handle">
                  {HANDLE} <span className="reel-caption-section">· {reel.section}</span>
                </div>
                <div className="reel-caption-text">{reel.caption}</div>
                <div className="reel-caption-tags">{reel.tags.join(" ")}</div>
                <div className="reel-sound">
                  <MusicNoteRoundedIcon fontSize={14} />
                  <span className="reel-sound-track">
                    <span>original sound — {profile.name.toLowerCase()} · {reel.section} · </span>
                    <span aria-hidden="true">original sound — {profile.name.toLowerCase()} · {reel.section} · </span>
                  </span>
                </div>
              </div>

              <div className="reel-rail">
                <a className="reel-avatar" href={links.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`Follow ${profile.name} on LinkedIn`}>
                  <img src="/icon.svg" alt="" width="44" height="44" />
                  <span className="reel-avatar-plus" aria-hidden="true">+</span>
                </a>
                <button
                  type="button"
                  className={`reel-action${likes[reel.id] ? " is-liked" : ""}`}
                  aria-pressed={!!likes[reel.id]}
                  aria-label="Like"
                  onClick={() => like(reel.id)}
                >
                  <FavoriteRoundedIcon fontSize={30} />
                  <span>{likes[reel.id] ? "liked" : "like"}</span>
                </button>
                <button type="button" className="reel-action" aria-label="Details" onClick={() => setSheet(i)}>
                  <ChatBubbleRoundedIcon fontSize={28} />
                  <span>details</span>
                </button>
                <button type="button" className="reel-action" aria-label="Share" onClick={() => share(reel)}>
                  <ShareRoundedIcon fontSize={28} />
                  <span>share</span>
                </button>
                <span className="reel-disc" aria-hidden="true">
                  <img src="/icon.svg" alt="" width="26" height="26" />
                </span>
              </div>
            </section>
          ))}
        </div>

        {hearts.map((h) => (
          <span key={h.key} className="reel-heart-burst" style={{ left: h.x, top: h.y }} aria-hidden="true">
            <FavoriteRoundedIcon fontSize={96} />
          </span>
        ))}

        {toast && <div className="reels-toast" role="status">{toast}</div>}

        {sheetReel && (
          <div className="reels-sheet-backdrop" onClick={() => setSheet(null)}>
            <div
              className="reels-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={`${sheetReel.title}: details`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="reels-sheet-grab" aria-hidden="true" />
              <div className="reels-sheet-head">
                <div>
                  <div className="reels-sheet-kicker">{sheetReel.section}</div>
                  <div className="reels-sheet-title">{sheetReel.title}</div>
                </div>
                <button type="button" className="reels-icon-btn" aria-label="Close details" onClick={() => setSheet(null)} autoFocus>
                  <CloseRoundedIcon fontSize={22} />
                </button>
              </div>
              <div className="reels-sheet-body">
                {sheetReel.details?.length ? (
                  sheetReel.details.map((d, k) => (
                    <div key={k} className="reels-sheet-item" style={stagger(k)}>
                      {d}
                    </div>
                  ))
                ) : sheetReel.certs ? (
                  sheetReel.certs.map((c, k) => (
                    <Link key={c.slug} to={`/certificate/${c.slug}`} className="reels-sheet-item reels-sheet-item--link" style={stagger(k)}>
                      {c.name} · {c.issuer} →
                    </Link>
                  ))
                ) : (
                  <div className="reels-sheet-item">{sheetReel.caption}</div>
                )}
                {sheetReel.certificateSlug && (
                  <Link to={`/certificate/${sheetReel.certificateSlug}`} className="reels-sheet-item reels-sheet-item--link">
                    view the internship certificate →
                  </Link>
                )}
                <div className="reels-sheet-tags">{sheetReel.tags.join(" ")}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="reels-nav">
        <button type="button" className="reels-icon-btn" aria-label="Previous reel" onClick={() => goTo(active - 1)} disabled={active === 0}>
          <KeyboardArrowUpRoundedIcon fontSize={28} />
        </button>
        <button type="button" className="reels-icon-btn" aria-label="Next reel" onClick={() => goTo(active + 1)} disabled={active === total - 1}>
          <KeyboardArrowDownRoundedIcon fontSize={28} />
        </button>
        <div className="reels-keys" aria-hidden="true">↑ ↓ scroll · double-click to like · d details · esc exit</div>
      </div>
      {/* Screen readers: the current reel's title. */}
      <span className="visually-hidden" aria-live="polite">{current.title}</span>
    </div>
  );
};

export default Reels;
