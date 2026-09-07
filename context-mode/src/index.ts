#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";
import { Store } from "./store.js";

async function main(): Promise<void> {
  if (process.argv.includes("--version")) {
    process.stdout.write(`${SERVER_NAME} ${SERVER_VERSION}\n`);
    return;
  }

  const config = loadConfig();
  mkdirSync(config.stateDir, { recursive: true });
  const store = new Store(config.stateDir);
  const server = createServer(config, store);

  const shutdown = () => {
    try {
      store.close();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // stdout carries the MCP framing, so diagnostics must go to stderr.
  process.stderr.write(
    `${SERVER_NAME} ${SERVER_VERSION} — workspace ${config.workspaceRoot}, state ${config.stateDir}\n`,
  );

  await server.connect(new StdioServerTransport());
}

main().catch((err: unknown) => {
  process.stderr.write(`${SERVER_NAME}: fatal: ${(err as Error).stack ?? String(err)}\n`);
  process.exit(1);
});
