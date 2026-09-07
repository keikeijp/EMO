import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Config } from "./config.js";
import {
  digestStream,
  formatBytes,
  formatStreamSummaries,
  numberFormat as nf,
  summarizeStream,
  type DigestOptions,
} from "./digest.js";
import { runCommand, resolveCwd, type ExecResult } from "./exec.js";
import { Store } from "./store.js";

export const SERVER_NAME = "context-mode";
export const SERVER_VERSION = "0.1.0";

/** Hard ceiling on a single ctx_read, so paging can never become a full dump. */
const MAX_READ_LINES = 2000;

function splitLines(s: string): string[] {
  if (s === "") return [];
  return s.replace(/\n$/, "").split("\n");
}

interface Combined {
  content: string;
  stdoutOffset: number;
  stderrOffset: number;
}

/**
 * Lays stdout and stderr into one artifact so every line number quoted in a
 * digest addresses the same file that ctx_read and ctx_search see.
 */
function combineStreams(stdout: string, stderr: string): Combined {
  const outLines = splitLines(stdout);
  const errLines = splitLines(stderr);
  const content = ["=== stdout ===", ...outLines, "=== stderr ===", ...errLines].join("\n") + "\n";
  return {
    content,
    stdoutOffset: 1,
    stderrOffset: outLines.length + 2,
  };
}

function digestOptions(config: Config): DigestOptions {
  return {
    headLines: config.headLines,
    tailLines: config.tailLines,
    maxNotableLines: config.maxNotableLines,
  };
}

function text(body: string) {
  return { content: [{ type: "text" as const, text: body }] };
}

function failure(body: string) {
  return { content: [{ type: "text" as const, text: body }], isError: true as const };
}

function savingsLine(captured: number, returned: number): string {
  if (captured === 0) return "context saved: nothing captured";
  const pct = captured <= returned ? 0 : ((captured - returned) / captured) * 100;
  return `context saved: ${formatBytes(captured)} captured → ${formatBytes(returned)} returned (${pct.toFixed(1)}% kept out of context)`;
}

/** Builds the compact report an agent gets back in place of raw output. */
export function renderExecDigest(
  result: ExecResult,
  artifactId: string,
  combined: Combined,
  config: Config,
): string {
  const opts = digestOptions(config);
  const status = result.timedOut
    ? `TIMED OUT after ${nf.format(result.durationMs)}ms`
    : result.signal
      ? `killed by ${result.signal}`
      : `exit ${result.exitCode}`;

  const summaries = [
    summarizeStream("stdout", result.stdout, result.stdoutTruncated),
    summarizeStream("stderr", result.stderr, result.stderrTruncated),
  ];

  const lines: string[] = [
    `$ ${result.command}`,
    `${status} · ${(result.durationMs / 1000).toFixed(2)}s · cwd ${result.cwd}`,
  ];

  const streamLine = formatStreamSummaries(summaries);
  lines.push(streamLine === "" ? "no output" : streamLine);
  lines.push(
    `artifact ${artifactId} — ctx_read({artifact_id:"${artifactId}", from, to}) · ctx_search({query, artifact_id:"${artifactId}"})`,
  );
  lines.push("");

  const stdoutDigest = digestStream("stdout", result.stdout, opts, combined.stdoutOffset);
  const stderrDigest = digestStream("stderr", result.stderr, opts, combined.stderrOffset);
  if (stdoutDigest.length > 0) lines.push(...stdoutDigest, "");
  if (stderrDigest.length > 0) lines.push(...stderrDigest, "");

  const captured = Buffer.byteLength(combined.content, "utf8");
  const draft = lines.join("\n");
  return `${draft}${savingsLine(captured, Buffer.byteLength(draft, "utf8"))}\n`;
}

/** Resolves a path and refuses anything outside the workspace root. */
function resolveInWorkspace(candidate: string, config: Config): string {
  const target = isAbsolute(candidate) ? candidate : resolve(config.workspaceRoot, candidate);
  const rel = relative(config.workspaceRoot, target);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`path must stay inside the workspace root (${config.workspaceRoot}); refused: ${target}`);
  }
  return target;
}

export function createServer(config: Config, store: Store): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  const execAndDigest = async (
    command: string,
    cwd: string | undefined,
    timeoutMs: number | undefined,
    stdin: string | undefined,
    label?: string,
  ): Promise<string> => {
    const raw = await runCommand({ command, cwd, timeoutMs, stdin }, config);
    // A piped script would otherwise be recorded as just its interpreter.
    const result = label ? { ...raw, command: label } : raw;
    const combined = combineStreams(result.stdout, result.stderr);
    const artifact = store.putArtifact({
      kind: "exec",
      label: result.command,
      content: combined.content,
      meta: {
        cwd: result.cwd,
        exitCode: result.exitCode,
        signal: result.signal,
        timedOut: result.timedOut,
        durationMs: result.durationMs,
      },
    });
    const digest = renderExecDigest(result, artifact.id, combined, config);
    const returned = Buffer.byteLength(digest, "utf8");
    store.recordReturnedBytes(artifact.id, returned);
    store.appendEvent(
      "exec",
      `${result.command} → ${result.timedOut ? "timeout" : `exit ${result.exitCode}`}`,
      artifact.id,
      { cwd: result.cwd, durationMs: result.durationMs, bytes: artifact.bytes },
    );
    return digest;
  };

  server.registerTool(
    "ctx_execute",
    {
      title: "Execute a command, keep its output out of context",
      description:
        "Runs a shell command confined to the workspace root. The full stdout/stderr is written to a local artifact; you get back a digest (status, notable error lines, head/tail with real line numbers) plus an artifact id to page or search. Prefer this over a raw shell tool for anything that may print a lot.",
      inputSchema: {
        command: z.string().min(1).describe("Shell command to run."),
        cwd: z.string().optional().describe("Working directory, absolute or relative to the workspace root."),
        timeout_ms: z.number().int().positive().optional().describe("Override the default wall-clock timeout."),
        stdin: z.string().optional().describe("Data to write to the command's stdin."),
      },
    },
    async ({ command, cwd, timeout_ms, stdin }) => {
      try {
        return text(await execAndDigest(command, cwd, timeout_ms, stdin));
      } catch (err) {
        return failure(`ctx_execute failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "ctx_batch_execute",
    {
      title: "Execute several commands in one round trip",
      description:
        "Runs a list of commands and returns one digest per command. Sequential by default; set parallel to run them concurrently. Saves both context and turn latency when you have several independent checks to run (lint, typecheck, tests).",
      inputSchema: {
        commands: z.array(z.string().min(1)).min(1).max(20).describe("Commands to run."),
        cwd: z.string().optional().describe("Working directory for all commands."),
        parallel: z.boolean().optional().describe("Run concurrently instead of in order (default false)."),
        timeout_ms: z.number().int().positive().optional(),
      },
    },
    async ({ commands, cwd, parallel, timeout_ms }) => {
      try {
        const run = (c: string) => execAndDigest(c, cwd, timeout_ms, undefined);
        const digests = parallel
          ? await Promise.all(commands.map(run))
          : await commands.reduce<Promise<string[]>>(
              async (acc, c) => [...(await acc), await run(c)],
              Promise.resolve([]),
            );
        return text(digests.join("\n" + "─".repeat(60) + "\n"));
      } catch (err) {
        return failure(`ctx_batch_execute failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "ctx_execute_file",
    {
      title: "Run a script file and digest its output",
      description:
        "Pipes a script into the given interpreter and digests the result. Use this for the code-first pattern: instead of reading a large dataset into context, write a short script that computes the answer and return only that.",
      inputSchema: {
        script: z.string().min(1).describe("Script source."),
        interpreter: z
          .string()
          .optional()
          .describe("Interpreter command (default: 'bash'). e.g. 'python3', 'node'."),
        cwd: z.string().optional(),
        timeout_ms: z.number().int().positive().optional(),
      },
    },
    async ({ script, interpreter, cwd, timeout_ms }) => {
      try {
        const runner = interpreter ?? "bash";
        const firstLine = script.split("\n").find((l) => l.trim() !== "") ?? "";
        const preview = firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
        return text(await execAndDigest(runner, cwd, timeout_ms, script, `${runner} <<< ${preview}`));
      } catch (err) {
        return failure(`ctx_execute_file failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "ctx_index",
    {
      title: "Index files for searching without reading them",
      description:
        "Stores and line-indexes files so you can ctx_search them later. Reading a large file into context costs its full size; indexing it costs one line per hit.",
      inputSchema: {
        paths: z.array(z.string().min(1)).min(1).max(200).describe("File paths inside the workspace root."),
        max_bytes: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Skip files larger than this (default 8 MB)."),
      },
    },
    async ({ paths, max_bytes }) => {
      const cap = max_bytes ?? 8 * 1024 * 1024;
      const report: string[] = [];
      for (const p of paths) {
        try {
          const abs = resolveInWorkspace(p, config);
          const size = statSync(abs).size;
          if (size > cap) {
            report.push(`skip  ${p} — ${formatBytes(size)} exceeds cap ${formatBytes(cap)}`);
            continue;
          }
          const content = readFileSync(abs, "utf8");
          const artifact = store.putArtifact({ kind: "file", label: p, content, meta: { path: abs } });
          store.appendEvent("index", `indexed ${p}`, artifact.id, { bytes: artifact.bytes });
          report.push(
            `ok    ${p} — ${formatBytes(artifact.bytes)} / ${nf.format(artifact.lines)} lines → artifact ${artifact.id}`,
          );
        } catch (err) {
          report.push(`error ${p} — ${(err as Error).message}`);
        }
      }
      return text(`${report.join("\n")}\n\nSearch them with ctx_search({query:"..."}).\n`);
    },
  );

  server.registerTool(
    "ctx_search",
    {
      title: "Full-text search across stored output and indexed files",
      description:
        "Searches every artifact and event with SQLite FTS5 and returns only matching lines with their line numbers. This is how you interrogate a 300 KB log for the price of a few lines.",
      inputSchema: {
        query: z.string().min(1).describe("FTS5 query, e.g. 'timeout NEAR/5 socket' or a plain phrase."),
        artifact_id: z.string().optional().describe("Restrict the search to one artifact."),
        limit: z.number().int().positive().max(200).optional().describe("Max hits (default 20)."),
      },
    },
    async ({ query, artifact_id, limit }) => {
      const n = limit ?? 20;
      let hits;
      try {
        hits = store.search(query, n, artifact_id);
      } catch {
        // FTS5 rejects some bare punctuation; retry the input as a literal phrase.
        const phrase = `"${query.replace(/"/g, '""')}"`;
        try {
          hits = store.search(phrase, n, artifact_id);
        } catch (err) {
          return failure(`ctx_search failed: ${(err as Error).message}`);
        }
      }
      if (hits.length === 0) return text(`no matches for ${JSON.stringify(query)}`);
      const body = hits
        .map((h) =>
          h.refKind === "event"
            ? `event#${h.refId} [${h.label}]  ${h.body}`
            : `${h.refId} L${h.lineNo} [${h.label}]  ${h.body}`,
        )
        .join("\n");
      return text(`${nf.format(hits.length)} hit(s):\n${body}\n`);
    },
  );

  server.registerTool(
    "ctx_read",
    {
      title: "Read a line range from a stored artifact",
      description:
        "Pages through an artifact without loading the whole thing. Line numbers match the ones quoted in digests and ctx_search hits.",
      inputSchema: {
        artifact_id: z.string().min(1),
        from: z.number().int().positive().optional().describe("First line, 1-based (default 1)."),
        to: z.number().int().positive().optional().describe("Last line, inclusive (default from+199)."),
      },
    },
    async ({ artifact_id, from, to }) => {
      const artifact = store.getArtifact(artifact_id);
      if (!artifact) return failure(`unknown artifact: ${artifact_id}`);
      const start = from ?? 1;
      const requestedEnd = to ?? start + 199;
      const end = Math.min(requestedEnd, start + MAX_READ_LINES - 1);
      try {
        const lines = await store.readLines(artifact_id, start, end);
        const rendered = lines
          .map((l, i) => `${String(start + i).padStart(6)}| ${l}`)
          .join("\n");
        const capped =
          requestedEnd > end ? `\n[range capped at ${nf.format(MAX_READ_LINES)} lines — call again from ${end + 1}]` : "";
        store.recordReturnedBytes(artifact_id, Buffer.byteLength(rendered, "utf8"));
        return text(
          `artifact ${artifact_id} [${artifact.kind}] ${artifact.label}\nlines ${nf.format(start)}-${nf.format(start + lines.length - 1)} of ${nf.format(artifact.lines)}\n\n${rendered}${capped}\n`,
        );
      } catch (err) {
        return failure(`ctx_read failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "ctx_fetch_and_index",
    {
      title: "Fetch a URL into the store instead of into context",
      description:
        "Downloads a URL, stores the body as an artifact and indexes it, returning only a digest. Disabled unless CTX_ALLOW_NETWORK is set.",
      inputSchema: {
        url: z.string().url(),
        max_bytes: z.number().int().positive().optional().describe("Response cap (default 8 MB)."),
      },
    },
    async ({ url, max_bytes }) => {
      if (!config.allowNetwork) {
        return failure("network access is disabled (set CTX_ALLOW_NETWORK=1 to enable)");
      }
      const cap = max_bytes ?? 8 * 1024 * 1024;
      try {
        const res = await fetch(url, { redirect: "follow" });
        const buf = Buffer.from(await res.arrayBuffer());
        const body = buf.subarray(0, cap).toString("utf8");
        const artifact = store.putArtifact({
          kind: "fetch",
          label: url,
          content: body,
          meta: { status: res.status, contentType: res.headers.get("content-type") },
        });
        store.appendEvent("fetch", `fetched ${url} (${res.status})`, artifact.id, { bytes: artifact.bytes });
        const opts = digestOptions(config);
        const digest = digestStream("body", body, opts, 0).join("\n");
        const out = `GET ${url} → ${res.status}\n${formatBytes(artifact.bytes)} / ${nf.format(artifact.lines)} lines${buf.length > cap ? " (capped)" : ""}\nartifact ${artifact.id}\n\n${digest}\n\n${savingsLine(artifact.bytes, Buffer.byteLength(digest, "utf8"))}\n`;
        store.recordReturnedBytes(artifact.id, Buffer.byteLength(out, "utf8"));
        return text(out);
      } catch (err) {
        return failure(`ctx_fetch_and_index failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "ctx_recent",
    {
      title: "Recover what happened earlier in this session",
      description:
        "Lists recent recorded actions (commands, indexes, fetches) with their artifact ids. Use after a compaction to pick the thread back up without re-running anything.",
      inputSchema: {
        limit: z.number().int().positive().max(200).optional().describe("How many events (default 25)."),
      },
    },
    async ({ limit }) => {
      const events = store.recentEvents(limit ?? 25);
      if (events.length === 0) return text("no recorded events yet");
      const body = events
        .map((e) => {
          const when = new Date(e.ts).toISOString().replace("T", " ").slice(0, 19);
          const ref = e.artifactId ? `  → artifact ${e.artifactId}` : "";
          return `${when}  [${e.kind}]  ${e.summary}${ref}`;
        })
        .join("\n");
      return text(`${body}\n`);
    },
  );

  server.registerTool(
    "ctx_stats",
    {
      title: "Context savings ledger",
      description: "Reports how many bytes were captured into the store versus returned into context.",
      inputSchema: {},
    },
    async () => {
      const s = store.stats();
      const pct = s.storedBytes === 0 ? 0 : ((s.storedBytes - s.returnedBytes) / s.storedBytes) * 100;
      return text(
        [
          `artifacts     ${nf.format(s.artifacts)}`,
          `events        ${nf.format(s.events)}`,
          `captured      ${formatBytes(s.storedBytes)}`,
          `returned      ${formatBytes(s.returnedBytes)}`,
          `kept out      ${formatBytes(Math.max(0, s.storedBytes - s.returnedBytes))} (${pct.toFixed(1)}%)`,
          `state dir     ${config.stateDir}`,
        ].join("\n") + "\n",
      );
    },
  );

  server.registerTool(
    "ctx_doctor",
    {
      title: "Diagnose the server's configuration",
      description: "Reports the resolved configuration and checks that the workspace and store are usable.",
      inputSchema: {},
    },
    async () => {
      const checks: string[] = [];
      try {
        resolveCwd(undefined, config);
        checks.push(`ok    workspace root readable: ${config.workspaceRoot}`);
      } catch (err) {
        checks.push(`FAIL  workspace root: ${(err as Error).message}`);
      }
      try {
        store.stats();
        checks.push(`ok    sqlite index usable: ${config.stateDir}`);
      } catch (err) {
        checks.push(`FAIL  sqlite index: ${(err as Error).message}`);
      }
      checks.push(`${config.allowExec ? "ok   " : "off  "} command execution (CTX_ALLOW_EXEC)`);
      checks.push(`${config.allowNetwork ? "ok   " : "off  "} network fetch (CTX_ALLOW_NETWORK)`);
      return text(
        [
          `${SERVER_NAME} ${SERVER_VERSION} on node ${process.version}`,
          "",
          ...checks,
          "",
          `timeout          ${nf.format(config.timeoutMs)} ms`,
          `capture cap      ${formatBytes(config.maxCaptureBytes)}`,
          `digest head/tail ${config.headLines}/${config.tailLines} lines`,
          `env allowlist    ${config.envAllowlist.join(", ")}`,
        ].join("\n") + "\n",
      );
    },
  );

  server.registerTool(
    "ctx_purge",
    {
      title: "Delete stored artifacts",
      description: "Removes artifacts older than the given age. Pass 0 to clear the whole store.",
      inputSchema: {
        older_than_hours: z.number().nonnegative().describe("Age threshold in hours; 0 clears everything."),
      },
    },
    async ({ older_than_hours }) => {
      const { removed, freedBytes } = store.purge(older_than_hours * 3600_000);
      store.appendEvent("purge", `purged ${removed} artifact(s)`, undefined, { freedBytes });
      return text(`removed ${nf.format(removed)} artifact(s), freed ${formatBytes(freedBytes)}\n`);
    },
  );

  return server;
}
