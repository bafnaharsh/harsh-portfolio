import React from "react";
import "../styles/About.css";
import FadeInSection from "./FadeInSection";
import Photo from "./Photo";
import { portfolio } from "../data/portfolio";

const { about, profile } = portfolio;

// Rendered width of the portrait photo, see About.css (hidden <=600px).
const WIDTHS = [{ when: "(max-width: 788px)", width: "200px" }, { width: "300px" }];

// Renders one paragraph's segments, reproducing the original inline markup:
// bold spans become <b>, linked spans become <a>.
const Paragraph = ({ segments }) => (
  <p>
    {segments.map((seg, i) => {
      if (seg.href) {
        return (
          <a key={i} href={seg.href}>
            {seg.text}
          </a>
        );
      }
      if (seg.bold) return <b key={i}>{seg.text}</b>;
      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
    })}
  </p>
);

const About = () => {
  const [one, two] = about.paragraphs;

  return (
    <div id="about">
            <FadeInSection>
        <div className="section-header">
          <h2 className="section-title">/ about</h2>
        </div>
        <div className="about-content">
          <div className="about-description">
            <Paragraph segments={one} />
            {about.techIntro}
            <ul className="tech-stack">
              {about.techStack.map((techItem, i) => (
                <FadeInSection as="li" key={i} delay={(i + 1) * 100 + "ms"}>
                  {techItem}
                </FadeInSection>
              ))}
            </ul>
            <Paragraph segments={two} />
          </div>
          <div className="about-image">
            <Photo photo={profile.aboutImage} widths={WIDTHS} loading="lazy" />
          </div>
        </div>
      </FadeInSection>
    </div>
  );
};

export default About;
