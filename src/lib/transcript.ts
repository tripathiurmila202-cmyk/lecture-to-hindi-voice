import { chunkSegments, chunkText, type Segment } from "./chunking";

/** Turns YouTube's caption file (its "json3" form) into timed lines. */
export function captionSegments(body: unknown): Segment[] {
  if (!body || typeof body !== "object") return [];
  const events = (body as Record<string, unknown>)["events"];
  if (!Array.isArray(events)) return [];
  return events.flatMap((e: unknown) => {
    if (!e || typeof e !== "object") return [];
    const event = e as Record<string, unknown>;
    const segs = event["segs"];
    const at = event["tStartMs"];
    if (!Array.isArray(segs) || typeof at !== "number") return [];
    const text = segs
      .map((s: unknown) => (s && typeof s === "object" ? (s as Record<string, unknown>)["utf8"] : ""))
      .filter((s): s is string => typeof s === "string")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    return text ? [{ text, start: at / 1000 }] : [];
  });
}

const STAMP = /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?\s*(.*)$/;

/**
 * Splits a script the visitor pasted into pieces. Time marks such as "1:05" (the way YouTube's
 * "Show transcript" copies) keep the pieces in step with the video; plain text gets start -1.
 */
export function parsePasted(text: string): Segment[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const timed: Segment[] = [];
  let stamps = 0;
  for (const line of lines) {
    const m = STAMP.exec(line);
    const last = timed[timed.length - 1];
    if (m) {
      stamps++;
      timed.push({ text: m[4] ?? "", start: Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) });
    } else if (last) {
      last.text = `${last.text} ${line}`.trim();
    } else {
      timed.push({ text: line, start: 0 });
    }
  }
  if (stamps >= 2 && STAMP.test(lines[0] ?? "")) return chunkSegments(timed);
  return chunkText(text).map((piece) => ({ text: piece, start: -1 }));
}
