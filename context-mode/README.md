# context-mode

An MCP server that keeps tool output **out of** the model's context window.

Coding agents don't usually run out of context because their instructions are too
long — they run out because a single `npm test`, `find`, or `grep` dumps a few
hundred kilobytes of output straight into the transcript, where it stays for the
rest of the session.

`context-mode` intercepts that. Commands run confined to your workspace, the full
output is written to a local artifact and indexed line by line with SQLite FTS5,
and the model gets back a **digest**: exit status, the lines that actually look
like failures, head and tail with real line numbers, and an artifact id it can
page or search when it needs more.

The output is still there. It just isn't in the context window.

## Measured savings

Run against this repository (Node 22, default 40/20 head/tail):

| command | raw output | digest returned | kept out of context |
|---|---|---|---|
| `npm ls --all` | 5.0 KB | 2.5 KB | 50.0% |
| `find node_modules -type f` | 186.5 KB | 4.5 KB | 97.6% |
| `grep -rn export node_modules/.../dist/esm` | 43.7 KB | 9.8 KB | 77.6% |
| `tsc --listFiles` | 18.7 KB | 5.4 KB | 71.1% |
| 4,013 warnings + a test failure | 129.0 KB | 733 B | 99.4% |

The digest is roughly constant in size, so the saving grows with the output. On a
5 KB command it buys you little; on the 186 KB `find` it is the difference between
a usable session and a compaction. Reproduce these with `ctx_stats` after a few
calls.

## Install

Requires Node **≥ 22.5** (for the built-in `node:sqlite`). No native modules.

```bash
npm install
npm run build
```

### Claude Code

```bash
claude mcp add context-mode -- node /absolute/path/to/context-mode/dist/index.js
```

### Any MCP client (`.mcp.json`)

```json
{
  "mcpServers": {
    "context-mode": {
      "command": "node",
      "args": ["/absolute/path/to/context-mode/dist/index.js"],
      "env": {
        "CTX_WORKSPACE_ROOT": "/path/to/your/project"
      }
    }
  }
}
```

## Tools

| tool | what it does |
|---|---|
| `ctx_execute` | Run a command; get a digest and an artifact id instead of raw output. |
| `ctx_batch_execute` | Run up to 20 commands, sequentially or in parallel, in one round trip. |
| `ctx_execute_file` | Pipe a script into an interpreter — the code-first pattern below. |
| `ctx_index` | Store and line-index files so they can be searched without being read. |
| `ctx_search` | FTS5 search across every artifact and event; returns matching lines only. |
| `ctx_read` | Page a line range out of an artifact. |
| `ctx_fetch_and_index` | Fetch a URL into the store rather than into context (off by default). |
| `ctx_recent` | List what happened earlier — recover the thread after a compaction. |
| `ctx_stats` | The savings ledger: bytes captured vs. bytes returned. |
| `ctx_doctor` | Resolved configuration and health checks. |
| `ctx_purge` | Delete artifacts older than N hours; `0` clears the store. |

### The three patterns it enables

**1. Digest instead of dump.** `ctx_execute` is a drop-in for a shell tool on
anything that might be noisy. Line numbers in the digest address the stored
artifact, so `L1204` in the notable list is the line `ctx_read` will hand back.

**2. Search instead of read.** A 300 KB test log costs a few lines if you query it:

```jsonc
ctx_execute({ command: "npm test" })          // → artifact 4f2a1c9e0b, digest only
ctx_search({ query: "ECONNREFUSED", artifact_id: "4f2a1c9e0b" })
ctx_read({ artifact_id: "4f2a1c9e0b", from: 1198, to: 1215 })
```

**3. Compute instead of load.** Don't read a dataset in to count things — have the
shell count them and return the number:

```jsonc
ctx_execute_file({
  interpreter: "bash",
  script: "jq -r '.records[].status' data.json | sort | uniq -c"
})
```

### Repeated messages collapse

A build that emits the same deprecation warning 4,000 times produces one digest
line, not 4,000. Messages are compared with digits normalised, so paths and
counters that differ don't defeat the grouping:

```
stdout notable (2 shown):
  L4015  error TS2345: Argument of type 'string' is not assignable
  L2  warning: 'foo1' is deprecated  (x4,013)
```

Those line numbers are real coordinates: `ctx_read({artifact_id, from: 4015, to: 4015})`
returns exactly that error, and `ctx_search` reports the same number.

## Configuration

All optional; defaults in brackets.

| variable | meaning |
|---|---|
| `CTX_WORKSPACE_ROOT` | Root that commands and paths are confined to. [`cwd`] |
| `CTX_STATE_DIR` | Where artifacts and the index live. [`$CTX_WORKSPACE_ROOT/.context-mode`] |
| `CTX_TIMEOUT_MS` | Wall-clock limit per command. [`120000`] |
| `CTX_MAX_CAPTURE_BYTES` | Stop capturing a stream past this. [`33554432`] |
| `CTX_HEAD_LINES` / `CTX_TAIL_LINES` | Lines kept in a digest. [`40` / `20`] |
| `CTX_MAX_NOTABLE_LINES` | Notable lines surfaced. [`25`] |
| `CTX_ENV_ALLOWLIST` | Extra env vars passed to children (comma-separated). |
| `CTX_ALLOW_EXEC` | Set to `0` to refuse all execution. [`1`] |
| `CTX_ALLOW_NETWORK` | Set to `1` to allow `ctx_fetch_and_index`. [`0`] |

## What the confinement is and isn't

Be clear about this before pointing it at anything untrusted.

**It does:** resolve every `cwd` and path through `realpath` and refuse anything
outside `CTX_WORKSPACE_ROOT` (symlinks out of the tree included); pass only
allowlisted environment variables to child processes, so API keys and tokens in
your shell are not inherited; enforce a wall-clock timeout, killing the whole
process group; cap how many bytes it will hold from a stream.

**It does not:** provide an OS-level security boundary. A command is still a
command — it runs as your user, with your network, and can reach outside the
workspace by its own means. This limits accidents and context bloat, not a
determined adversary. If you need a real boundary, run the whole server inside
a container or VM.

## Development

```bash
npm test     # builds, then runs 43 unit and end-to-end tests
```

The end-to-end suite starts the server as a subprocess and drives it through the
MCP client SDK over stdio, so the tools are exercised exactly as a client sees them.

## Prior art

The idea — treating tool *output* as the neglected half of the context problem —
comes from [Context Mode](https://github.com/mksglu/context-mode), which is
distributed under the Elastic License 2.0. This is an independent MIT
implementation written from that premise, not a fork or a port of its code.

## License

MIT
