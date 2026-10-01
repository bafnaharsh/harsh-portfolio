import React, { useState } from "react";
import "../styles/Intro.css";
import { TypeAnimation } from "react-type-animation";
import { EmailRoundedIcon, ArticleRoundedIcon } from "./Icons";
import FadeInSection from "./FadeInSection";
import AsciiPortrait from "./AsciiPortrait";
import PdfViewerModal from "./PdfViewerModal";
import HoverPreview from "./HoverPreview";
import { useHydrated } from "../hooks/useHydrated";
import { portfolio } from "../data/portfolio";

const { profile, links } = portfolio;

// Display forms derived from the data — nothing here is hardcoded.
const emailAddress = links.email.replace(/^mailto:/i, "");
// First page of public/HarshBafna.pdf — see scripts/generate-previews.mjs.
const resumeShot = { src: "/previews/resume.webp", width: 396, height: 560 };

const fullGreeting = `${profile.greeting.before}${profile.greeting.name}${profile.greeting.after}`;

// Read once at mount: the typing effect only runs on first paint anyway.
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Intro = () => {
  const [showResume, setShowResume] = useState(false);
  const [reduceMotion] = useState(prefersReducedMotion);
  // The pre-rendered HTML (and the hydration pass) carry the name as plain
  // text in .intro-name-ssr. Intro.css hides it while JavaScript is on, so the
  // first paint is the same "hi, |" the typing animation starts from; it is
  // shown without JavaScript (index.html <noscript>) and under reduced motion.
  const hydrated = useHydrated();

  return (
    <div id="intro">
      <div className="intro-simulation">
        <AsciiPortrait />
      </div>
      <div className="intro-block">
        {/* aria-label gives screen readers the whole greeting at once instead of
            the partial strings the typing animation passes through. */}
        <h1 className="intro-title" aria-label={fullGreeting}>
          {profile.greeting.before}
          <span className="intro-name" aria-hidden="true">
            {!hydrated ? (
              <span className="intro-name-ssr">{profile.greeting.name}</span>
            ) : reduceMotion ? (
              <span>{profile.greeting.name}</span>
            ) : (
              <TypeAnimation sequence={[profile.greeting.name]} wrapper="span" cursor={false} repeat={0} />
            )}
          </span>
          {profile.greeting.after}
          <span className="intro-cursor" aria-hidden="true">|</span>
        </h1>
        <FadeInSection>
          <div className="intro-desc">{profile.summary}</div>
          <div className="intro-actions">
            <HoverPreview title="Email" detail={emailAddress} hint="opens your mail app" placement="top">
              <a href={links.email} className="intro-contact">
                <EmailRoundedIcon />
                {" Say hi!"}
              </a>
            </HoverPreview>
            <HoverPreview
              title="Resume"
              detail="PDF · opens in a viewer here"
              image={resumeShot}
              placement="top"
            >
              <button
                type="button"
                className="intro-contact intro-contact--button"
                onClick={() => setShowResume(true)}
              >
                <ArticleRoundedIcon />
                Resume
              </button>
            </HoverPreview>
          </div>
        </FadeInSection>
        {showResume && (
          <PdfViewerModal
            title={`Resume — ${profile.name}`}
            src={links.resume}
            shareUrl={`${window.location.origin}/resume`}
            onClose={() => setShowResume(false)}
          />
        )}
      </div>
    </div>
  );
};

export default Intro;
