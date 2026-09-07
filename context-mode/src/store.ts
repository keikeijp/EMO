import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type ArtifactKind = "exec" | "file" | "fetch";

export interface Artifact {
  id: string;
  kind: ArtifactKind;
  label: string;
  createdAt: number;
  bytes: number;
  lines: number;
  returnedBytes: number;
  path: string;
  meta: Record<string, unknown>;
}

export interface SearchHit {
  refKind: string;
  refId: string;
  lineNo: number;
  body: string;
  label: string;
}

export interface EventRow {
  id: number;
  ts: number;
  kind: string;
  summary: string;
  artifactId: string | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS artifacts (
  id             TEXT PRIMARY KEY,
  kind           TEXT NOT NULL,
  label          TEXT NOT NULL,
  created_at     INTEGER NOT NULL,
  bytes          INTEGER NOT NULL,
  lines          INTEGER NOT NULL,
  returned_bytes INTEGER NOT NULL DEFAULT 0,
  path           TEXT NOT NULL,
  meta           TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS artifacts_created_at ON artifacts(created_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,
  kind        TEXT NOT NULL,
  summary     TEXT NOT NULL,
  artifact_id TEXT,
  detail      TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(
  body,
  ref_kind UNINDEXED,
  ref_id   UNINDEXED,
  line_no  UNINDEXED,
  label    UNINDEXED,
  tokenize = 'unicode61'
);
`;

/**
 * Durable side of the server: full payloads live on disk, a line-level FTS5
 * index makes them searchable, and an append-only event log lets an agent
 * reconstruct what happened after its conversation has been compacted.
 */
export class Store {
  readonly #db: DatabaseSync;
  readonly #artifactDir: string;

  constructor(stateDir: string) {
    this.#artifactDir = join(stateDir, "artifacts");
    mkdirSync(this.#artifactDir, { recursive: true });
    this.#db = new DatabaseSync(join(stateDir, "index.db"));
    this.#db.exec("PRAGMA journal_mode = WAL");
    this.#db.exec("PRAGMA synchronous = NORMAL");
    this.#db.exec(SCHEMA);
  }

  close(): void {
    this.#db.close();
  }

  static newId(): string {
    return randomBytes(5).toString("hex");
  }

  /** Persists `content` as an artifact and indexes it line by line. */
  putArtifact(input: {
    kind: ArtifactKind;
    label: string;
    content: string;
    meta?: Record<string, unknown>;
  }): Artifact {
    const id = Store.newId();
    const path = join(this.#artifactDir, `${id}.txt`);
    writeFileSync(path, input.content, "utf8");

    const lines = input.content.length === 0 ? 0 : input.content.split("\n").length;
    const artifact: Artifact = {
      id,
      kind: input.kind,
      label: input.label,
      createdAt: Date.now(),
      bytes: Buffer.byteLength(input.content, "utf8"),
      lines,
      returnedBytes: 0,
      path,
      meta: input.meta ?? {},
    };

    this.#db
      .prepare(
        `INSERT INTO artifacts (id, kind, label, created_at, bytes, lines, returned_bytes, path, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        artifact.id,
        artifact.kind,
        artifact.label,
        artifact.createdAt,
        artifact.bytes,
        artifact.lines,
        0,
        artifact.path,
        JSON.stringify(artifact.meta),
      );

    this.#indexLines(id, input.label, input.content);
    return artifact;
  }

  #indexLines(artifactId: string, label: string, content: string): void {
    if (content.length === 0) return;
    const insert = this.#db.prepare(
      `INSERT INTO search_fts (body, ref_kind, ref_id, line_no, label) VALUES (?, 'artifact', ?, ?, ?)`,
    );
    this.#db.exec("BEGIN");
    try {
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const body = lines[i] ?? "";
        if (body.trim() === "") continue;
        insert.run(body, artifactId, i + 1, label);
      }
      this.#db.exec("COMMIT");
    } catch (err) {
      this.#db.exec("ROLLBACK");
      throw err;
    }
  }

  /** Records how many bytes a digest actually spent, for the savings ledger. */
  recordReturnedBytes(artifactId: string, bytes: number): void {
    this.#db
      .prepare(`UPDATE artifacts SET returned_bytes = returned_bytes + ? WHERE id = ?`)
      .run(bytes, artifactId);
  }

  getArtifact(id: string): Artifact | null {
    const row = this.#db.prepare(`SELECT * FROM artifacts WHERE id = ?`).get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    return {
      id: row.id as string,
      kind: row.kind as ArtifactKind,
      label: row.label as string,
      createdAt: Number(row.created_at),
      bytes: Number(row.bytes),
      lines: Number(row.lines),
      returnedBytes: Number(row.returned_bytes),
      path: row.path as string,
      meta: JSON.parse((row.meta as string) || "{}") as Record<string, unknown>,
    };
  }

  /** Reads a 1-based, inclusive line range without loading the whole artifact. */
  async readLines(id: string, from: number, to: number): Promise<string[]> {
    const artifact = this.getArtifact(id);
    if (!artifact) throw new Error(`unknown artifact: ${id}`);
    const out: string[] = [];
    const rl = createInterface({
      input: createReadStream(artifact.path, "utf8"),
      crlfDelay: Infinity,
    });
    let n = 0;
    for await (const line of rl) {
      n++;
      if (n < from) continue;
      if (n > to) break;
      out.push(line);
    }
    rl.close();
    return out;
  }

  appendEvent(kind: string, summary: string, artifactId?: string, detail?: Record<string, unknown>): number {
    const ts = Date.now();
    const detailJson = JSON.stringify(detail ?? {});
    const info = this.#db
      .prepare(`INSERT INTO events (ts, kind, summary, artifact_id, detail) VALUES (?, ?, ?, ?, ?)`)
      .run(ts, kind, summary, artifactId ?? null, detailJson);
    const eventId = Number(info.lastInsertRowid);
    this.#db
      .prepare(`INSERT INTO search_fts (body, ref_kind, ref_id, line_no, label) VALUES (?, 'event', ?, 0, ?)`)
      .run(`${summary} ${detailJson}`, String(eventId), kind);
    return eventId;
  }

  recentEvents(limit: number): EventRow[] {
    const rows = this.#db
      .prepare(`SELECT id, ts, kind, summary, artifact_id FROM events ORDER BY ts DESC, id DESC LIMIT ?`)
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: Number(r.id),
      ts: Number(r.ts),
      kind: r.kind as string,
      summary: r.summary as string,
      artifactId: (r.artifact_id as string | null) ?? null,
    }));
  }

  search(query: string, limit: number, refId?: string): SearchHit[] {
    const sql = refId
      ? `SELECT body, ref_kind, ref_id, line_no, label FROM search_fts
         WHERE search_fts MATCH ? AND ref_id = ? ORDER BY rank LIMIT ?`
      : `SELECT body, ref_kind, ref_id, line_no, label FROM search_fts
         WHERE search_fts MATCH ? ORDER BY rank LIMIT ?`;
    const stmt = this.#db.prepare(sql);
    const rows = (refId ? stmt.all(query, refId, limit) : stmt.all(query, limit)) as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      refKind: r.ref_kind as string,
      refId: r.ref_id as string,
      lineNo: Number(r.line_no),
      body: r.body as string,
      label: r.label as string,
    }));
  }

  listArtifacts(limit: number): Artifact[] {
    const rows = this.#db
      .prepare(`SELECT id FROM artifacts ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.getArtifact(r.id as string)).filter((a): a is Artifact => a !== null);
  }

  stats(): { artifacts: number; storedBytes: number; returnedBytes: number; events: number } {
    const a = this.#db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS stored, COALESCE(SUM(returned_bytes),0) AS returned FROM artifacts`,
      )
      .get() as Record<string, unknown>;
    const e = this.#db.prepare(`SELECT COUNT(*) AS n FROM events`).get() as Record<string, unknown>;
    return {
      artifacts: Number(a.n),
      storedBytes: Number(a.stored),
      returnedBytes: Number(a.returned),
      events: Number(e.n),
    };
  }

  /** Drops artifacts older than `olderThanMs`; pass 0 to drop everything. */
  purge(olderThanMs: number): { removed: number; freedBytes: number } {
    const cutoff = olderThanMs === 0 ? Date.now() + 1 : Date.now() - olderThanMs;
    const rows = this.#db
      .prepare(`SELECT id, path, bytes FROM artifacts WHERE created_at < ?`)
      .all(cutoff) as Record<string, unknown>[];

    let freed = 0;
    for (const row of rows) {
      const path = row.path as string;
      try {
        freed += statSync(path).size;
        rmSync(path, { force: true });
      } catch {
        // Blob already gone; the row still needs clearing.
      }
      this.#db.prepare(`DELETE FROM search_fts WHERE ref_kind = 'artifact' AND ref_id = ?`).run(row.id as string);
      this.#db.prepare(`DELETE FROM artifacts WHERE id = ?`).run(row.id as string);
    }
    return { removed: rows.length, freedBytes: freed };
  }
}
