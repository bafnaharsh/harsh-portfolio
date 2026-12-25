import React, { useRef, useState } from "react";
import { SendRoundedIcon } from "./Icons";

const canShareFiles = () => {
  const file = new File([""], "a.pdf", { type: "application/pdf" });
  return Boolean(navigator.canShare?.({ files: [file] }));
};

/**
 * Sends the PDF itself through the phone's share sheet: the page shows only a
 * picture of it there (PdfFrame.jsx). Where a browser cannot share files it
 * shares the PDF's address, and where it cannot share at all it copies that.
 * PdfFrame.css shows the button on touch screens only.
 */
const SharePdf = ({ file, className = "" }) => {
  const [note, setNote] = useState("");
  const kept = useRef({ file: null, pdf: null });

  // The download starts as the finger goes down: a browser only opens the share
  // sheet for a few seconds after a tap.
  const download = () => {
    if (kept.current.file !== file) {
      const pdf = fetch(file).then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const name = decodeURIComponent(file.split("/").pop());
        return new File([await response.blob()], name, { type: "application/pdf" });
      });
      kept.current = { file, pdf };
      pdf.catch(() => {
        kept.current = { file: null, pdf: null }; // try again on the next tap
      });
    }
    return kept.current.pdf;
  };

  const say = (text) => {
    setNote(text);
    setTimeout(() => setNote(""), 2500);
  };

  const share = async () => {
    const url = new URL(file, window.location.href).href;
    try {
      if (!navigator.share) {
        await navigator.clipboard.writeText(url);
        say("Link copied");
        return;
      }
      let data = { url };
      if (canShareFiles()) {
        setNote("Preparing…");
        // Only the file: given a title or a link as well, some apps send that instead.
        data = await download().then((pdf) => ({ files: [pdf] }), () => data);
        setNote("");
      }
      await navigator.share(data);
    } catch (error) {
      if (error?.name === "AbortError") return; // the share sheet was closed
      // On a slow connection the download can outlast the tap. It is here now.
      say(error?.name === "NotAllowedError" ? "Tap again" : "Couldn't share");
    }
  };

  return (
    <button
      type="button"
      className={`pdf-share ${className}`}
      onPointerDown={() => canShareFiles() && download().catch(() => {})}
      onClick={share}
    >
      <SendRoundedIcon fontSize={18} />
      <span aria-live="polite">{note || "Share PDF"}</span>
    </button>
  );
};

export default SharePdf;
