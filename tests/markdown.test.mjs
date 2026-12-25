// The Agent view renders src/lib/markdown.js with a small renderer that covers
// only the syntax that file writes. These fail if a document outgrows it.
import test from "node:test";
import assert from "node:assert/strict";
import { portfolio } from "../src/data/portfolio.js";
import { renderRouteMarkdown } from "../src/lib/markdown.js";
import { INLINE, parseBlocks } from "../src/lib/markdownBlocks.js";

const ROUTES = ["/", "/resume", "/photography", ...portfolio.certifications.map((c) => `/certificate/${c.slug}`)];

/** The text left once every inline construct has been taken out. */
const plain = (text) => {
  let out = "";
  let rest = text;
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    const [, code, bold, label, , italic] = m;
    out += rest.slice(0, m.index) + (code !== undefined ? "" : plain(bold ?? label ?? italic));
    rest = rest.slice(m.index + m[0].length);
  }
  return out + rest;
};

for (const route of ROUTES) {
  test(`${route}: every construct in the document is one the renderer knows`, () => {
    const blocks = parseBlocks(renderRouteMarkdown(portfolio, route, { siteUrl: "" }));
    assert.equal(blocks[0].type, "heading");
    assert.equal(blocks[0].level, 1);
    for (const block of blocks) {
      for (const text of block.items ?? [block.text ?? ""]) {
        // Unsupported: tables, quotes, ordered or nested lists, fences, HTML, escapes, images.
        assert.doesNotMatch(text, /^\s*(?:[|>]|[*+] |\d+[.)]\s|```|~~~|- )/m, `unsupported block syntax: ${text}`);
        assert.doesNotMatch(plain(text), /[`*_\\]|\]\(|!\[|<[a-z/]/i, `leftover inline syntax: ${text}`);
      }
    }
  });
}

test("parseBlocks: headings, rules, lists and paragraphs", () => {
  assert.deepEqual(parseBlocks("# A\n\ntext\nmore\n\n---\n- one\n- two\n\nend"), [
    { type: "heading", level: 1, text: "A" },
    { type: "paragraph", text: "text\nmore" },
    { type: "rule" },
    { type: "list", items: ["one", "two"], loose: false },
    { type: "paragraph", text: "end" },
  ]);
});

test("parseBlocks: a blank line between items keeps one, loose list", () => {
  assert.deepEqual(parseBlocks("- one\n\n- two"), [{ type: "list", items: ["one", "two"], loose: true }]);
});
