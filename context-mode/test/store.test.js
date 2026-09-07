import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Store } from "../dist/store.js";

const dir = mkdtempSync(join(tmpdir(), "ctx-store-"));
const store = new Store(dir);
after(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

test("putArtifact records size and line count", () => {
  const a = store.putArtifact({ kind: "exec", label: "echo hi", content: "hi\nthere\n" });
  const loaded = store.getArtifact(a.id);
  assert.equal(loaded.label, "echo hi");
  assert.equal(loaded.bytes, 9);
  assert.ok(loaded.lines >= 2);
});

test("search finds an indexed line and reports its line number", () => {
  const a = store.putArtifact({
    kind: "exec",
    label: "npm test",
    content: ["ok", "connection refused by peer", "ok"].join("\n"),
  });
  const hits = store.search("refused", 10, a.id);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].lineNo, 2);
  assert.equal(hits[0].refId, a.id);
});

test("search can be scoped to a single artifact", () => {
  const a = store.putArtifact({ kind: "file", label: "a.txt", content: "needle here" });
  store.putArtifact({ kind: "file", label: "b.txt", content: "needle there" });
  const scoped = store.search("needle", 10, a.id);
  assert.equal(scoped.length, 1);
  const global = store.search("needle", 10);
  assert.ok(global.length >= 2);
});

test("readLines returns an inclusive 1-based range", async () => {
  const content = Array.from({ length: 20 }, (_, i) => `l${i + 1}`).join("\n");
  const a = store.putArtifact({ kind: "file", label: "range.txt", content });
  assert.deepEqual(await store.readLines(a.id, 3, 5), ["l3", "l4", "l5"]);
  assert.deepEqual(await store.readLines(a.id, 20, 25), ["l20"]);
});

test("events are recorded and searchable", () => {
  store.appendEvent("exec", "ran the migration script", undefined, { note: "zebra" });
  const recent = store.recentEvents(5);
  assert.ok(recent.some((e) => e.summary.includes("migration")));
  assert.ok(store.search("zebra", 5).some((h) => h.refKind === "event"));
});

test("stats accumulate captured and returned bytes", () => {
  const before = store.stats();
  const a = store.putArtifact({ kind: "exec", label: "big", content: "x".repeat(1000) });
  store.recordReturnedBytes(a.id, 50);
  const afterStats = store.stats();
  assert.equal(afterStats.storedBytes - before.storedBytes, 1000);
  assert.equal(afterStats.returnedBytes - before.returnedBytes, 50);
});

test("purge(0) clears the store and its index", () => {
  const a = store.putArtifact({ kind: "file", label: "gone.txt", content: "ephemeral marker" });
  assert.ok(store.search("ephemeral", 5).length > 0);
  const { removed } = store.purge(0);
  assert.ok(removed > 0);
  assert.equal(store.getArtifact(a.id), null);
  assert.equal(store.search("ephemeral", 5).length, 0);
  assert.equal(store.stats().artifacts, 0);
});
