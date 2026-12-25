// The part of a stylesheet one pre-rendered page needs, for inlining into its
// HTML. Pure string work on minified CSS: no browser, no dependency.
//
// A rule is kept when its selector can match the page's markup: every class and
// id it names is in the HTML (or in KEEP). Element, attribute and pseudo parts
// are ignored, so this only ever keeps too much, never too little.

// State classes the page's own JavaScript adds after hydration. The full
// stylesheet normally arrives first, but nothing should depend on that race.
const KEEP = [
  "is-visible", "show", "collapsing", "ig--live", "is-active", "is-settled",
  "back-to-top--visible", "reels-pill--dim", "view-toggle--dim",
];

/** Index just past the "}" that closes the "{" at `open`. */
function blockEnd(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") {
      i = css.indexOf(c, i + 1);
      while (css[i - 1] === "\\") i = css.indexOf(c, i + 1);
      if (i < 0) break;
    } else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  throw new Error("critical-css: unbalanced braces");
}

/** [{ head, body }] for the rules directly inside `css`; body is null for @import-like statements. */
function rules(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    const semi = css.indexOf(";", i);
    if (semi >= 0 && (open < 0 || semi < open)) {
      out.push({ head: css.slice(i, semi).trim(), body: null });
      i = semi + 1;
      continue;
    }
    if (open < 0) break;
    const end = blockEnd(css, open);
    out.push({ head: css.slice(i, open).trim(), body: css.slice(open + 1, end - 1) });
    i = end;
  }
  return out;
}

/** Splits on commas that are not inside () or []. */
function splitSelectors(selector) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    if ("([".includes(selector[i])) depth++;
    else if (")]".includes(selector[i])) depth--;
    else if (selector[i] === "," && depth === 0) {
      parts.push(selector.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(selector.slice(from));
  return parts;
}

const names = (s) => [...s.matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]);

function canMatch(selector, present) {
  const bare = selector.replace(/\[[^\]]*\]/g, "").replace(/:not\((?:[^()]|\([^()]*\))*\)/g, "");
  return splitSelectors(bare).some((part) => {
    // :is(.a, .b) and :where(...) match when any alternative does.
    const groups = [...part.matchAll(/:(?:is|where)\(((?:[^()]|\([^()]*\))*)\)/g)].map((m) => m[1]);
    const outside = part.replace(/:(?:is|where)\((?:[^()]|\([^()]*\))*\)/g, "");
    return (
      names(outside).every((n) => present.has(n)) &&
      groups.every((g) => splitSelectors(g).some((alt) => names(alt).every((n) => present.has(n))))
    );
  });
}

function filter(css, present) {
  let out = "";
  for (const { head, body } of rules(css)) {
    if (body === null) continue; // @charset / @import: not used in this project's bundles
    if (/^@(media|supports|layer|container)\b/.test(head)) {
      const inner = filter(body, present);
      if (inner) out += `${head}{${inner}}`;
    } else if (head.startsWith("@")) out += `${head}{${body}}`;
    else if (canMatch(head, present)) out += `${head}{${body}}`;
  }
  return out;
}

/** `css` reduced to what `html` can use. */
export function criticalCss(css, html) {
  const present = new Set(KEEP);
  for (const m of html.matchAll(/\s(?:class|id)="([^"]*)"/g)) m[1].split(/\s+/).forEach((n) => n && present.add(n));
  const kept = filter(css.replace(/\/\*[\s\S]*?\*\//g, ""), present);
  // Drop the keyframes nothing kept refers to.
  const withoutFrames = rules(kept).filter((r) => !/^@(-webkit-)?keyframes/.test(r.head)).map((r) => r.body).join(" ");
  return rules(kept)
    .filter((r) => {
      const frames = /^@(?:-webkit-)?keyframes\s+(\S+)/.exec(r.head);
      return !frames || new RegExp(`(?<![\\w-])${frames[1]}(?![\\w-])`).test(withoutFrames);
    })
    .map((r) => `${r.head}{${r.body}}`)
    .join("");
}
