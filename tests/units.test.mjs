// Run with `npm test` (Node's built-in test runner, no extra dependency).
import test from "node:test";
import assert from "node:assert/strict";
import { extractStat, reels } from "../src/data/reels.js";
import { themeFor, STYLES } from "../src/lib/reelAudio.js";
import { safeDecode } from "../src/utils/safeDecode.js";

const stat = (s) => {
  const r = extractStat([s]);
  return r && `${r.prefix}${r.value}${r.unit} ${r.label}`;
};

test("extractStat: the numbers on the site read right", () => {
  assert.equal(stat("indexing a 1.5M+ SKU product catalog"), "1.5M+ SKU product catalog");
  assert.equal(stat("Cut turnaround from days to under 2 minutes"), "<2 minutes");
  assert.equal(stat("Achieved 88+% predictive accuracy for hotspots"), "88+% predictive accuracy");
  assert.equal(stat("Led 5+ ML engineers in a 24+ member team"), "24+ member team");
});

test("extractStat: digits glued to letters and years are not headline numbers", () => {
  assert.equal(extractStat(["Built S3 and GPT-4 pipelines"]), null);
  assert.equal(extractStat(["Went from 12s to 3s latency"]), null);
  assert.equal(extractStat(["Shipped in 2024"]), null);
});

test("every reel names a style that exists, and has a stat only when one was found", () => {
  for (const reel of reels) {
    assert.ok(STYLES[reel.music.style], `${reel.id}: unknown music style ${reel.music.style}`);
    if (reel.stat) assert.ok(reel.stat.label.length > 0, `${reel.id}: empty stat label`);
  }
});

test("themeFor is deterministic, in range, and distinct per reel", () => {
  const seen = new Set();
  for (const reel of reels) {
    const a = themeFor(reel.music);
    const b = themeFor({ ...reel.music });
    assert.deepEqual(a, b, `${reel.id}: not deterministic`);
    const [lo, hi] = STYLES[reel.music.style].bpm;
    assert.ok(a.bpm >= lo && a.bpm <= hi, `${reel.id}: bpm ${a.bpm} outside ${lo}-${hi}`);
    assert.ok(a.lead.every((n) => n === 0 || n <= 86), `${reel.id}: lead note out of range`);
    seen.add(`${a.key}|${a.bpm}|${a.chords.join("/")}|${a.lead.join(",")}`);
  }
  assert.equal(seen.size, reels.length, "two reels share the same loop");
});

test("safeDecode never throws", () => {
  assert.equal(safeDecode("a%20b"), "a b");
  assert.equal(safeDecode("%E0%A4%A"), "");
  assert.equal(safeDecode("%"), "");
});
