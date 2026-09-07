import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = dirname(fileURLToPath(import.meta.url));
const entry = join(here, "..", "dist", "index.js");

const workspace = mkdtempSync(join(tmpdir(), "ctx-e2e-ws-"));
const state = mkdtempSync(join(tmpdir(), "ctx-e2e-state-"));

let client;
let transport;

before(async () => {
  transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: process.env.HOME ?? workspace,
      CTX_WORKSPACE_ROOT: workspace,
      CTX_STATE_DIR: state,
      CTX_HEAD_LINES: "5",
      CTX_TAIL_LINES: "3",
    },
  });
  client = new Client({ name: "context-mode-test", version: "0.0.0" });
  await client.connect(transport);
});

after(async () => {
  await client?.close();
  rmSync(workspace, { recursive: true, force: true });
  rmSync(state, { recursive: true, force: true });
});

const textOf = (res) => res.content.map((c) => c.text).join("\n");

test("server advertises the full tool set", async () => {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    "ctx_batch_execute",
    "ctx_doctor",
    "ctx_execute",
    "ctx_execute_file",
    "ctx_fetch_and_index",
    "ctx_index",
    "ctx_purge",
    "ctx_read",
    "ctx_recent",
    "ctx_search",
    "ctx_stats",
  ]);
  for (const t of tools) {
    assert.ok(t.description && t.description.length > 20, `${t.name} needs a usable description`);
  }
});

test("ctx_execute returns a digest instead of the full output", async () => {
  const res = await client.callTool({
    name: "ctx_execute",
    arguments: { command: "seq 1 5000" },
  });
  const out = textOf(res);
  // 5000 lines is ~24 KB raw; the digest must be a small fraction of that.
  assert.ok(Buffer.byteLength(out) < 2000, `digest was ${Buffer.byteLength(out)} bytes`);
  assert.match(out, /exit 0/);
  assert.match(out, /lines elided/);
  assert.match(out, /artifact [0-9a-f]{10}/);
  assert.match(out, /kept out of context/);
});

test("ctx_search reaches output that never entered context", async () => {
  await client.callTool({
    name: "ctx_execute",
    arguments: { command: "seq 1 3000; echo 'FATAL: disk quota exceeded'" },
  });
  const res = await client.callTool({
    name: "ctx_search",
    arguments: { query: "quota", limit: 5 },
  });
  const out = textOf(res);
  assert.match(out, /disk quota exceeded/);
  assert.match(out, /L\d+/);
});

test("ctx_read pages an artifact at the line numbers the digest quoted", async () => {
  const exec = await client.callTool({
    name: "ctx_execute",
    arguments: { command: "seq 1 500" },
  });
  const artifactId = textOf(exec).match(/artifact ([0-9a-f]{10})/)[1];
  const res = await client.callTool({
    name: "ctx_read",
    arguments: { artifact_id: artifactId, from: 2, to: 4 },
  });
  const out = textOf(res);
  // Line 1 is the '=== stdout ===' header, so line 2 is the first real line.
  assert.match(out, /^\s+2\| 1$/m);
  assert.match(out, /^\s+4\| 3$/m);
});

test("ctx_execute surfaces failures as notable lines", async () => {
  const res = await client.callTool({
    name: "ctx_execute",
    arguments: { command: "echo 'Error: something broke' >&2; exit 2" },
  });
  const out = textOf(res);
  assert.match(out, /exit 2/);
  assert.match(out, /notable/);
  assert.match(out, /something broke/);
});

test("ctx_index and scoped search work on a real file", async () => {
  writeFileSync(join(workspace, "notes.txt"), "alpha\nbeta pomegranate\ngamma\n");
  const indexed = await client.callTool({
    name: "ctx_index",
    arguments: { paths: ["notes.txt"] },
  });
  const artifactId = textOf(indexed).match(/artifact ([0-9a-f]{10})/)[1];
  const res = await client.callTool({
    name: "ctx_search",
    arguments: { query: "pomegranate", artifact_id: artifactId },
  });
  assert.match(textOf(res), /L2 \[notes\.txt\]/);
});

test("ctx_batch_execute reports each command separately", async () => {
  const res = await client.callTool({
    name: "ctx_batch_execute",
    arguments: { commands: ["echo one", "echo two", "exit 7"] },
  });
  const out = textOf(res);
  assert.match(out, /\$ echo one/);
  assert.match(out, /\$ echo two/);
  assert.match(out, /exit 7/);
});

test("ctx_execute_file runs the code-first pattern", async () => {
  const res = await client.callTool({
    name: "ctx_execute_file",
    arguments: {
      interpreter: "bash",
      script: "seq 1 100000 | awk '{s+=$1} END {print \"sum=\" s}'",
    },
  });
  assert.match(textOf(res), /sum=5000050000/);
});

test("paths outside the workspace are refused", async () => {
  const res = await client.callTool({
    name: "ctx_execute",
    arguments: { command: "echo nope", cwd: "/etc" },
  });
  assert.equal(res.isError, true);
  assert.match(textOf(res), /must stay inside the workspace root/);
});

test("network fetching is off unless explicitly enabled", async () => {
  const res = await client.callTool({
    name: "ctx_fetch_and_index",
    arguments: { url: "https://example.com" },
  });
  assert.equal(res.isError, true);
  assert.match(textOf(res), /network access is disabled/);
});

test("ctx_recent reconstructs the session after a compaction", async () => {
  const res = await client.callTool({ name: "ctx_recent", arguments: { limit: 50 } });
  const out = textOf(res);
  assert.match(out, /\[exec\]/);
  assert.match(out, /\[index\]/);
  assert.match(out, /→ artifact [0-9a-f]{10}/);
});

test("ctx_stats shows more captured than returned", async () => {
  const res = await client.callTool({ name: "ctx_stats", arguments: {} });
  const out = textOf(res);
  const captured = out.match(/captured\s+([\d.]+) KB/);
  assert.ok(captured, `expected a KB-scale capture total, got:\n${out}`);
  assert.match(out, /kept out\s+.*\(\d/);
});

test("ctx_doctor reports a healthy configuration", async () => {
  const res = await client.callTool({ name: "ctx_doctor", arguments: {} });
  const out = textOf(res);
  assert.match(out, /workspace root readable/);
  assert.match(out, /sqlite index usable/);
  assert.doesNotMatch(out, /FAIL/);
});

test("ctx_purge clears the store", async () => {
  const res = await client.callTool({ name: "ctx_purge", arguments: { older_than_hours: 0 } });
  assert.match(textOf(res), /removed \d+ artifact\(s\)/);
  const stats = await client.callTool({ name: "ctx_stats", arguments: {} });
  assert.match(textOf(stats), /artifacts\s+0/);
});
