import React from "react";
import { OpenInNewRoundedIcon } from "./Icons";
import SharePdf from "./SharePdf";
import { portfolio } from "../data/portfolio";
import "../styles/PdfFrame.css";

/**
 * A PDF inside the page. Touch screens get a picture of its first page that
 * opens the real file: Chrome on Android cannot show a PDF inside a page, and
 * iPhones show only the first page. PdfFrame.css picks one of the two. The
 * hidden one is not downloaded: `loading="lazy"` on the PDF, and a <picture>
 * with a source for touch screens only. (A lazy picture starts late, and with a
 * preload in the page's head Safari downloads it twice.)
 *
 * `src` may carry viewer options (#view=FitH).
 */
const TOUCH = "(hover: none) and (pointer: coarse)"; // the same as in PdfFrame.css
const PdfFrame = ({ title, src, className }) => {
  const file = src.split("#")[0];
  const [width, height] = portfolio.pdfPages[file] ?? [];
  return (
    <>
      {/* The key makes another PDF another frame: a new src in the same frame
          would add a step to the browser's history. */}
      <iframe key={src} title={title} loading="lazy" src={src} className={`pdf-inline ${className}`} />
      <div className="pdf-page">
        <a href={file} target="_blank" rel="noopener noreferrer">
          {width && (
            <picture key={file}>
              <source media={TOUCH} srcSet={file.replace(/\.pdf$/, ".webp")} />
              <img fetchPriority="high" src="data:," width={width} height={height} alt={title} />
            </picture>
          )}
        </a>
        <div className="pdf-page-actions">
          <a className="cert-page-open" href={file} target="_blank" rel="noopener noreferrer">
            <OpenInNewRoundedIcon fontSize={18} />
            Open PDF
          </a>
          <SharePdf file={file} className="cert-page-open" />
        </div>
      </div>
    </>
  );
};

export default PdfFrame;
