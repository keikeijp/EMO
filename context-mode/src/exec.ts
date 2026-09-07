import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { relative, resolve, isAbsolute } from "node:path";
import type { Config } from "./config.js";

export interface ExecRequest {
  command: string;
  cwd?: string;
  timeoutMs?: number;
  stdin?: string;
  env?: Record<string, string>;
}

export interface ExecResult {
  command: string;
  cwd: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
}

/**
 * Resolves `candidate` against the workspace and refuses anything that escapes
 * it. Symlinks are resolved first so a link out of the tree cannot be used as
 * a way around the check.
 */
export function resolveCwd(candidate: string | undefined, config: Config): string {
  const target = candidate
    ? isAbsolute(candidate)
      ? candidate
      : resolve(config.workspaceRoot, candidate)
    : config.workspaceRoot;

  let real: string;
  try {
    real = realpathSync(target);
  } catch {
    throw new Error(`cwd does not exist: ${target}`);
  }

  const root = realpathSync(config.workspaceRoot);
  const rel = relative(root, real);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(
      `cwd must stay inside the workspace root (${root}); refused: ${real}`,
    );
  }
  return real;
}

function buildEnv(config: Config, extra?: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of config.envAllowlist) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return { ...env, ...(extra ?? {}) };
}

/** Accumulates a stream up to a byte ceiling, then stops keeping the rest. */
class CappedBuffer {
  #chunks: Buffer[] = [];
  #bytes = 0;
  truncated = false;

  constructor(private readonly cap: number) {}

  push(chunk: Buffer): void {
    if (this.#bytes >= this.cap) {
      this.truncated = true;
      return;
    }
    const room = this.cap - this.#bytes;
    if (chunk.length > room) {
      this.#chunks.push(chunk.subarray(0, room));
      this.#bytes = this.cap;
      this.truncated = true;
    } else {
      this.#chunks.push(chunk);
      this.#bytes += chunk.length;
    }
  }

  toString(): string {
    return Buffer.concat(this.#chunks).toString("utf8");
  }
}

export function runCommand(request: ExecRequest, config: Config): Promise<ExecResult> {
  if (!config.allowExec) {
    return Promise.reject(new Error("execution is disabled (set CTX_ALLOW_EXEC=1 to enable)"));
  }
  const cwd = resolveCwd(request.cwd, config);
  const timeoutMs = request.timeoutMs ?? config.timeoutMs;
  const started = Date.now();

  return new Promise<ExecResult>((resolvePromise, rejectPromise) => {
    const child = spawn(request.command, {
      cwd,
      shell: true,
      env: buildEnv(config, request.env),
      detached: true, // lets us signal the whole process group on timeout
      stdio: ["pipe", "pipe", "pipe"],
    });

    const stdout = new CappedBuffer(config.maxCaptureBytes);
    const stderr = new CappedBuffer(config.maxCaptureBytes);
    let timedOut = false;
    let settled = false;

    const killTree = (signal: NodeJS.Signals) => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, signal);
      } catch {
        try {
          child.kill(signal);
        } catch {
          // Process already gone.
        }
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree("SIGTERM");
      // Escalate if the group ignores SIGTERM.
      setTimeout(() => killTree("SIGKILL"), 2_000).unref();
    }, timeoutMs);

    child.stdout?.on("data", (c: Buffer) => stdout.push(c));
    child.stderr?.on("data", (c: Buffer) => stderr.push(c));

    if (request.stdin !== undefined) child.stdin?.end(request.stdin);
    else child.stdin?.end();

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rejectPromise(err);
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        command: request.command,
        cwd,
        exitCode: code,
        signal,
        timedOut,
        durationMs: Date.now() - started,
        stdout: stdout.toString(),
        stderr: stderr.toString(),
        stdoutTruncated: stdout.truncated,
        stderrTruncated: stderr.truncated,
      });
    });
  });
}
