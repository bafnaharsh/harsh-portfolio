// The markdown-negotiation edge function: its two pure helpers decide who gets
// markdown instead of HTML, so a regression here silently breaks the agent view.
// Needs Node >= 22.18 (it strips the TypeScript types on import).
import test from "node:test";
import assert from "node:assert/strict";
import { prefersMarkdown, markdownPathFor } from "../netlify/edge-functions/markdown-negotiation.ts";

test("prefersMarkdown: browsers get HTML, markdown clients get markdown", () => {
  assert.equal(prefersMarkdown(null), false);
  assert.equal(prefersMarkdown("text/html,application/xhtml+xml,*/*;q=0.8"), false);
  assert.equal(prefersMarkdown("*/*"), false);
  assert.equal(prefersMarkdown("text/markdown"), true);
  assert.equal(prefersMarkdown("TEXT/MARKDOWN"), true);
  assert.equal(prefersMarkdown("text/markdown;q=0"), false);
  assert.equal(prefersMarkdown("text/html;q=0.9, text/markdown;q=0.9"), true);
  assert.equal(prefersMarkdown("text/html, text/markdown;q=0.5"), false);
});

test("markdownPathFor maps routes to documents and ignores the rest", () => {
  assert.equal(markdownPathFor("/"), "/_md/index.md");
  assert.equal(markdownPathFor("/resume/"), "/_md/resume.md");
  assert.equal(markdownPathFor("/photography"), "/_md/photography.md");
  assert.equal(markdownPathFor("/cert/think-tank"), "/_md/certificate/think-tank.md");
  assert.equal(markdownPathFor("/certificate/think-tank"), "/_md/certificate/think-tank.md");
  assert.equal(markdownPathFor("/reels"), null);
  assert.equal(markdownPathFor("/nope"), null);
});
