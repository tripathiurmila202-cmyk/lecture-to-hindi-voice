/** Largest piece of lecture text sent for translation in one request. */
export const CHUNK_SIZE = 500;

export interface Segment {
  text: string;
  /** Seconds from the start of the video. */
  start: number;
}

function hardSplit(piece: string, size: number): string[] {
  const out: string[] = [];
  let rest = piece.trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf(" ", size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Splits text into pieces of at most `size` characters, breaking at sentence ends where it can. */
export function chunkText(text: string, size: number = CHUNK_SIZE): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?。！？।]+[.!?。！？।]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let current = "";
  for (const raw of sentences) {
    for (const sentence of hardSplit(raw, size)) {
      const joined = current ? `${current} ${sentence}` : sentence;
      if (joined.length <= size) {
        current = joined;
      } else {
        if (current) chunks.push(current);
        current = sentence;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Groups timed transcript lines into pieces of at most `size` characters, keeping each piece's start time. */
export function chunkSegments(segments: Segment[], size: number = CHUNK_SIZE): Segment[] {
  const chunks: Segment[] = [];
  let current: Segment | null = null;
  for (const seg of segments) {
    const text = seg.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    for (const piece of hardSplit(text, size)) {
      if (current && current.text.length + 1 + piece.length <= size) {
        current.text = `${current.text} ${piece}`;
      } else {
        if (current) chunks.push(current);
        current = { text: piece, start: seg.start };
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Some phones report each live-mic result as everything heard so far.
 * Returns only the words that were not already in the previous result.
 */
export function newSpeech(previous: string, next: string): string {
  const prev = previous.trim();
  const cur = next.trim();
  if (!prev) return cur;
  if (cur.toLowerCase().startsWith(prev.toLowerCase())) return cur.slice(prev.length).trim();
  return cur;
}

/** Reads the video id out of a YouTube link, or returns null. */
export function youtubeId(link: string): string | null {
  const m = link
    .trim()
    .match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}
