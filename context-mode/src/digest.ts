/**
 * Turns a large payload into the smallest thing that still answers
 * "what happened?" — head, tail, and the lines a human would actually grep for.
 */

export interface DigestOptions {
  headLines: number;
  tailLines: number;
  maxNotableLines: number;
}

export interface StreamSummary {
  name: string;
  bytes: number;
  lines: number;
  truncated: boolean;
}

interface Notable {
  lineNo: number;
  body: string;
  severity: number;
  count: number;
}

const PATTERNS: Array<{ re: RegExp; severity: number }> = [
  { re: /\b(?:panic|fatal|segmentation fault|core dumped)\b/i, severity: 5 },
  { re: /\bTraceback \(most recent call last\)/, severity: 5 },
  { re: /\b(?:error|exception)\b/i, severity: 4 },
  { re: /(?:^|\s)(?:FAIL|FAILED|FAILURE)(?:\s|:|$)/, severity: 4 },
  { re: /\b(?:assert(?:ion)?\s+(?:failed|error))\b/i, severity: 4 },
  { re: /\bcannot find|not found|no such file\b/i, severity: 3 },
  { re: /\b(?:warning|warn|deprecated)\b/i, severity: 2 },
];

function severityOf(line: string): number {
  let best = 0;
  for (const { re, severity } of PATTERNS) {
    if (severity > best && re.test(line)) best = severity;
  }
  return best;
}

/** Collapses runs of the same message so one repeated warning costs one line. */
function collapse(notables: Notable[]): Notable[] {
  const bySignature = new Map<string, Notable>();
  for (const n of notables) {
    // Digits vary between otherwise identical messages (paths, counters, timings).
    const signature = `${n.severity}:${n.body.trim().replace(/\d+/g, "#").slice(0, 200)}`;
    const seen = bySignature.get(signature);
    if (seen) seen.count++;
    else bySignature.set(signature, { ...n });
  }
  return [...bySignature.values()];
}

export function extractNotable(lines: string[], limit: number): Notable[] {
  const found: Notable[] = [];
  for (let i = 0; i < lines.length; i++) {
    const body = lines[i] ?? "";
    if (body.trim() === "") continue;
    const severity = severityOf(body);
    if (severity === 0) continue;
    found.push({ lineNo: i + 1, body: body.trim(), severity, count: 1 });
  }
  const collapsed = collapse(found);
  collapsed.sort((a, b) => b.severity - a.severity || a.lineNo - b.lineNo);
  return collapsed.slice(0, limit);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const nf = new Intl.NumberFormat("en-US");

/**
 * Renders the head/tail/notable view of one stream. `lineOffset` is the line
 * number this stream starts at inside the stored artifact, so every number
 * printed here can be fed straight back into ctx_read.
 */
export function digestStream(
  name: string,
  content: string,
  opts: DigestOptions,
  lineOffset = 0,
): string[] {
  if (content === "") return [];
  const lines = content.split("\n");
  // A trailing newline yields a final empty element that is not a real line.
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  if (lines.length === 0) return [];

  const out: string[] = [];
  const notable = extractNotable(lines, opts.maxNotableLines);
  if (notable.length > 0) {
    out.push(`${name} notable (${notable.length} shown):`);
    for (const n of notable) {
      const repeat = n.count > 1 ? `  (x${nf.format(n.count)})` : "";
      out.push(`  L${n.lineNo + lineOffset}  ${truncateLine(n.body)}${repeat}`);
    }
    out.push("");
  }

  const head = Math.min(opts.headLines, lines.length);
  const tail = Math.min(opts.tailLines, Math.max(0, lines.length - head));
  const elided = lines.length - head - tail;

  const render = (i: number) => `  ${String(i + 1 + lineOffset).padStart(6)}| ${truncateLine(lines[i] ?? "")}`;
  out.push(`${name} (${nf.format(lines.length)} lines):`);
  for (let i = 0; i < head; i++) out.push(render(i));
  if (elided > 0) out.push(`  [... ${nf.format(elided)} lines elided ...]`);
  for (let i = lines.length - tail; i < lines.length; i++) {
    if (i < head) continue;
    out.push(render(i));
  }
  return out;
}

function truncateLine(line: string, max = 400): string {
  return line.length <= max ? line : `${line.slice(0, max)}… (+${nf.format(line.length - max)} chars)`;
}

export function summarizeStream(name: string, content: string, truncated: boolean): StreamSummary {
  const lines = content === "" ? 0 : content.replace(/\n$/, "").split("\n").length;
  return { name, bytes: Buffer.byteLength(content, "utf8"), lines, truncated };
}

export function formatStreamSummaries(summaries: StreamSummary[]): string {
  return summaries
    .filter((s) => s.bytes > 0)
    .map((s) => `${s.name} ${formatBytes(s.bytes)} / ${nf.format(s.lines)} lines${s.truncated ? " (capture capped)" : ""}`)
    .join(" · ");
}

export { nf as numberFormat };
