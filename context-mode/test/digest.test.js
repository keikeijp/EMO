import { strict as assert } from "node:assert";
import { test } from "node:test";
import { digestStream, extractNotable, formatBytes } from "../dist/digest.js";

const OPTS = { headLines: 3, tailLines: 2, maxNotableLines: 10 };

test("extractNotable ranks errors above warnings", () => {
  const lines = ["all good", "warning: deprecated api", "Error: connection refused", "still fine"];
  const notable = extractNotable(lines, 10);
  assert.equal(notable.length, 2);
  assert.match(notable[0].body, /Error: connection refused/);
  assert.equal(notable[0].lineNo, 3);
  assert.match(notable[1].body, /warning/);
});

test("extractNotable collapses repeated messages that differ only in numbers", () => {
  const lines = Array.from({ length: 50 }, (_, i) => `warning: file ${i} is deprecated`);
  const notable = extractNotable(lines, 10);
  assert.equal(notable.length, 1, "50 near-identical warnings should collapse to one row");
  assert.equal(notable[0].count, 50);
});

test("extractNotable ignores clean output", () => {
  assert.deepEqual(extractNotable(["ok", "done", ""], 10), []);
});

test("digestStream elides the middle and keeps head and tail", () => {
  const content = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`).join("\n");
  const out = digestStream("stdout", content, OPTS).join("\n");
  assert.match(out, /line 1$/m);
  assert.match(out, /line 3$/m);
  assert.doesNotMatch(out, /line 50$/m);
  assert.match(out, /95 lines elided/);
  assert.match(out, /line 99$/m);
  assert.match(out, /line 100$/m);
});

test("digestStream line numbers respect the artifact offset", () => {
  const content = "alpha\nbeta\ngamma";
  const withOffset = digestStream("stderr", content, OPTS, 10).join("\n");
  // Offset 10 means 'alpha' is line 11 of the combined artifact.
  assert.match(withOffset, /^\s+11\| alpha$/m);
  assert.match(withOffset, /^\s+13\| gamma$/m);
});

test("digestStream reports notable line numbers in artifact coordinates", () => {
  const content = "fine\nError: boom\nfine";
  const out = digestStream("stdout", content, OPTS, 100).join("\n");
  assert.match(out, /L102\s+Error: boom/);
});

test("digestStream returns nothing for an empty stream", () => {
  assert.deepEqual(digestStream("stdout", "", OPTS), []);
});

test("digestStream does not invent a trailing blank line", () => {
  const out = digestStream("stdout", "one\ntwo\n", OPTS).join("\n");
  assert.match(out, /\(2 lines\)/);
});

test("formatBytes scales units", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB");
});
