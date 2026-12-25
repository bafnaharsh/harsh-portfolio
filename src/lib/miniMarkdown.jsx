// Renders the markdown that src/lib/markdown.js writes, and only that: headings,
// rules, flat "- " lists, paragraphs, and inline code / bold / italic / links.
// The Agent view used react-markdown for this, 37 kB gzip of parser for a
// grammar we generate ourselves. tests/markdown.test.mjs fails if markdown.js
// ever starts using syntax this does not cover.
import React from "react";
import { INLINE, parseBlocks } from "./markdownBlocks";

function inline(text, LinkTag) {
  const out = [];
  let rest = text;
  let key = 0;
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    if (m.index) out.push(rest.slice(0, m.index));
    const [, code, bold, label, href, italic] = m;
    if (code !== undefined) out.push(<code key={key}>{code}</code>);
    else if (bold !== undefined) out.push(<strong key={key}>{inline(bold, LinkTag)}</strong>);
    else if (href !== undefined) out.push(<LinkTag key={key} href={href}>{inline(label, LinkTag)}</LinkTag>);
    else out.push(<em key={key}>{inline(italic, LinkTag)}</em>);
    key += 1;
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) out.push(rest);
  return out;
}

export default function MiniMarkdown({ children, LinkTag = "a" }) {
  return parseBlocks(children).map((b, i) => {
    if (b.type === "rule") return <hr key={i} />;
    if (b.type === "list") {
      return (
        <ul key={i}>
          {b.items.map((item, k) => (
            <li key={k}>{b.loose ? <p>{inline(item, LinkTag)}</p> : inline(item, LinkTag)}</li>
          ))}
        </ul>
      );
    }
    const Tag = b.type === "heading" ? `h${b.level}` : "p";
    return <Tag key={i}>{inline(b.text, LinkTag)}</Tag>;
  });
}
