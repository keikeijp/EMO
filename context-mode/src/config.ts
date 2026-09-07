import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";

/** Runtime configuration, resolved once at startup from the environment. */
export interface Config {
  /** Commands may only run with a cwd at or below this directory. */
  workspaceRoot: string;
  /** Where artifacts and the SQLite index live. */
  stateDir: string;
  /** Wall-clock ceiling for a single execution. */
  timeoutMs: number;
  /** Stop reading a stream once it has produced this many bytes. */
  maxCaptureBytes: number;
  /** Leading lines kept in a digest. */
  headLines: number;
  /** Trailing lines kept in a digest. */
  tailLines: number;
  /** Notable (error-ish) lines surfaced in a digest. */
  maxNotableLines: number;
  /** Environment variables passed through to child processes. */
  envAllowlist: string[];
  /** Commands are refused unless this is true. */
  allowExec: boolean;
  /** Refuse ctx_fetch_and_index unless this is true. */
  allowNetwork: boolean;
}

const DEFAULT_ENV_ALLOWLIST = ["PATH", "HOME", "LANG", "LC_ALL", "TZ", "TERM", "SHELL", "TMPDIR"];

function num(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number, got ${JSON.stringify(raw)}`);
  }
  return Math.floor(parsed);
}

function bool(env: NodeJS.ProcessEnv, name: string, fallback: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
}

function list(env: NodeJS.ProcessEnv, name: string, fallback: string[]): string[] {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const extra = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set([...fallback, ...extra])];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const workspaceRoot = resolve(env.CTX_WORKSPACE_ROOT?.trim() || process.cwd());
  const stateDirRaw = env.CTX_STATE_DIR?.trim();
  const stateDir = stateDirRaw
    ? resolve(stateDirRaw.startsWith("~") ? stateDirRaw.replace("~", homedir()) : stateDirRaw)
    : resolve(workspaceRoot, ".context-mode");

  if (!isAbsolute(workspaceRoot)) {
    throw new Error(`workspaceRoot did not resolve to an absolute path: ${workspaceRoot}`);
  }

  return {
    workspaceRoot,
    stateDir,
    timeoutMs: num(env, "CTX_TIMEOUT_MS", 120_000),
    maxCaptureBytes: num(env, "CTX_MAX_CAPTURE_BYTES", 32 * 1024 * 1024),
    headLines: num(env, "CTX_HEAD_LINES", 40),
    tailLines: num(env, "CTX_TAIL_LINES", 20),
    maxNotableLines: num(env, "CTX_MAX_NOTABLE_LINES", 25),
    envAllowlist: list(env, "CTX_ENV_ALLOWLIST", DEFAULT_ENV_ALLOWLIST),
    allowExec: bool(env, "CTX_ALLOW_EXEC", true),
    allowNetwork: bool(env, "CTX_ALLOW_NETWORK", false),
  };
}
