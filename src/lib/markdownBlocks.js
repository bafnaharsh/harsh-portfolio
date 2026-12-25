// The parsing half of miniMarkdown.jsx, on its own so `node --test` can import it.

/** Inline syntax, in priority order: code, bold, link, italic. */
export const INLINE = /`([^`]+)`|\*\*([\s\S]+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*)\*/;

/** Splits a document into { type, level?, text?, items?, loose? } blocks. Pure. */
export function parseBlocks(markdown) {
  const blocks = [];
  let open = null; // the paragraph or list the next line may continue
  let gap = false; // a blank line since that block's last line
  for (const line of markdown.split("\n")) {
    if (!line.trim()) {
      gap = true;
      continue;
    }
    const heading = /^(#{1,6}) (.+)$/.exec(line);
    if (heading) blocks.push((open = { type: "heading", level: heading[1].length, text: heading[2] }));
    else if (/^---+$/.test(line)) blocks.push((open = { type: "rule" }));
    else if (line.startsWith("- ")) {
      // A blank line between two items does not end the list: it makes it "loose".
      if (open?.type !== "list") blocks.push((open = { type: "list", items: [], loose: false }));
      else if (gap) open.loose = true;
      open.items.push(line.slice(2));
    } else if (open?.type === "paragraph" && !gap) open.text += `\n${line}`;
    else blocks.push((open = { type: "paragraph", text: line }));
    gap = false;
  }
  return blocks;
}
