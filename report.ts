/*
 * REPORT · what the client receives.
 * This module turns the analysis findings into a readable Markdown report.
 * The format is:
 *   1. A short verdict (title) that tells the client the overall outcome.
 *   2. A list of key numbers/metrics (points).
 *   3. Evidence links or explanations that back up each point (evidence).
 *   4. Optional raw data for debugging (data) – not shown in the default view.
 */
export type Findings = {
  title: string; // short verdict, e.g., "Wallet up 12% in 30 days"
  points: string[]; // bullet‑point numbers or statements
  evidence: string[]; // URLs or text that support each point, same order as points
  data?: unknown; // optional raw data, omitted from the rendered markdown
};

/**
 * Render a Findings object as Markdown.
 * The function builds a string with:
 *   ## <title>
 *   (blank line)
 *   - <point 1>
 *   - <point 2>
 *   ...
 *   (blank line)
 *   **Evidence**
 *   - <evidence 1>
 *   - <evidence 2>
 *   ...
 * If the evidence array is shorter than points, missing entries are ignored.
 */
export function render(f: Findings): string {
  const lines: string[] = [];
  // Verdict / title
  lines.push(`## ${f.title}`);
  lines.push("");
  // Numbers / key points
  for (const p of f.points) {
    lines.push(`- ${p}`);
  }
  // Evidence section if any evidence provided
  if (f.evidence && f.evidence.length > 0) {
    lines.push("");
    lines.push("**Evidence**");
    lines.push("");
    for (const e of f.evidence) {
      lines.push(`- ${e}`);
    }
  }
  return lines.join("\n");
}
