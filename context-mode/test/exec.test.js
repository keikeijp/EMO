import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { loadConfig } from "../dist/config.js";
import { resolveCwd, runCommand } from "../dist/exec.js";

const root = mkdtempSync(join(tmpdir(), "ctx-exec-"));
mkdirSync(join(root, "sub"), { recursive: true });
after(() => rmSync(root, { recursive: true, force: true }));

const config = loadConfig({ CTX_WORKSPACE_ROOT: root, CTX_TIMEOUT_MS: "5000" });

test("runs a command and captures stdout", async () => {
  const r = await runCommand({ command: "echo hello" }, config);
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout.trim(), "hello");
  assert.equal(r.timedOut, false);
});

test("captures stderr and a non-zero exit code", async () => {
  const r = await runCommand({ command: "echo oops >&2; exit 3" }, config);
  assert.equal(r.exitCode, 3);
  assert.match(r.stderr, /oops/);
});

test("feeds stdin to the command", async () => {
  const r = await runCommand({ command: "cat", stdin: "piped input" }, config);
  assert.equal(r.stdout, "piped input");
});

test("times out and reports it rather than hanging", async () => {
  const r = await runCommand({ command: "sleep 30", timeoutMs: 300 }, config);
  assert.equal(r.timedOut, true);
  assert.notEqual(r.exitCode, 0);
});

test("caps captured output at maxCaptureBytes", async () => {
  const small = loadConfig({ CTX_WORKSPACE_ROOT: root, CTX_MAX_CAPTURE_BYTES: "100" });
  const r = await runCommand({ command: "yes abcdefgh | head -n 1000" }, small);
  assert.equal(r.stdoutTruncated, true);
  assert.ok(Buffer.byteLength(r.stdout) <= 100);
});

test("passes only allowlisted environment variables through", async () => {
  process.env.CTX_TEST_SECRET = "do-not-leak";
  try {
    const r = await runCommand({ command: "echo \"[${CTX_TEST_SECRET:-absent}]\"" }, config);
    assert.equal(r.stdout.trim(), "[absent]");
  } finally {
    delete process.env.CTX_TEST_SECRET;
  }
});

test("allows an explicitly supplied env var", async () => {
  const r = await runCommand({ command: "echo $GREETING", env: { GREETING: "ohayo" } }, config);
  assert.equal(r.stdout.trim(), "ohayo");
});

test("resolveCwd accepts a directory inside the workspace", () => {
  assert.equal(resolveCwd("sub", config).endsWith("/sub"), true);
});

test("resolveCwd refuses a path outside the workspace", () => {
  assert.throws(() => resolveCwd("/etc", config), /must stay inside the workspace root/);
  assert.throws(() => resolveCwd("../..", config), /must stay inside the workspace root/);
});

test("resolveCwd refuses a symlink that escapes the workspace", () => {
  const link = join(root, "escape");
  symlinkSync(tmpdir(), link);
  assert.throws(() => resolveCwd("escape", config), /must stay inside the workspace root/);
});

test("resolveCwd rejects a directory that does not exist", () => {
  assert.throws(() => resolveCwd("nope", config), /does not exist/);
});

test("execution can be disabled entirely", async () => {
  const off = loadConfig({ CTX_WORKSPACE_ROOT: root, CTX_ALLOW_EXEC: "false" });
  await assert.rejects(runCommand({ command: "echo hi" }, off), /execution is disabled/);
});

test("a command writing inside the workspace still works", async () => {
  writeFileSync(join(root, "seed.txt"), "seed\n");
  const r = await runCommand({ command: "cat seed.txt" }, config);
  assert.equal(r.stdout.trim(), "seed");
});
