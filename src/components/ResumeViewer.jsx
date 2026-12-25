import React from "react";
import { Link } from "../lib/router";
import { ArrowBackRoundedIcon, OpenInNewRoundedIcon, ArticleRoundedIcon } from "./Icons";
import FadeInSection from "./FadeInSection";
import PdfFrame from "./PdfFrame";
import SharePdf from "./SharePdf";
import "../styles/ArtGallery.css";
import "../styles/Certificates.css";
import { portfolio } from "../data/portfolio";

// Resume source comes from the single source of truth so the homepage button
// and this page can never drift apart.
const RESUME_FILE = portfolio.links.resume;

// Standalone, shareable resume page at /resume. Renders the full PDF inline
// (fit-to-page) plus a back link to the home page. Mirrors the /cert/:slug
// page so resume and certificates are presented the same way.
const ResumeViewer = () => (
  <div className="cert-page">
    <div className="section-header">
      <Link to="/" className="back-button" aria-label="Back to home">
        <ArrowBackRoundedIcon />
      </Link>
      <p className="section-title">/ resume</p>
    </div>

    <FadeInSection>
      <div className="cert-page-head">
        <span className="cert-page-icon">
          <ArticleRoundedIcon />
        </span>
        <div className="cert-page-meta">
          <h1 className="cert-page-title">Resume</h1>
          <span className="cert-page-issuer">{portfolio.profile.name}</span>
        </div>
        <div className="cert-page-actions">
          <a
            className="cert-page-open"
            href={RESUME_FILE}
            target="_blank"
            rel="noopener noreferrer"
          >
            <OpenInNewRoundedIcon fontSize={18} />
            Open PDF
          </a>
          <SharePdf file={RESUME_FILE} className="cert-page-open" />
        </div>
      </div>
    </FadeInSection>

    <FadeInSection delay="150ms">
      <div className="cert-page-frame-wrap">
        <PdfFrame
          title={`${portfolio.profile.name} resume`}
          src={`${RESUME_FILE}#view=FitH`}
          className="cert-page-frame"
        />
      </div>
    </FadeInSection>
  </div>
);

export default ResumeViewer;
