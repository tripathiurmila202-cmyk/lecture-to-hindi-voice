import { describe, expect, it } from "vitest";
import { chunkSegments, chunkText, newSpeech, youtubeId } from "@/lib/chunking";

describe("lecture chunking", () => {
  it("splits long text into pieces of at most 500 characters without losing words", () => {
    const text = Array.from({ length: 400 }, (_, i) => `Sentence number ${i} about physics.`).join(" ");
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(500);
    expect(chunks.join(" ")).toBe(text);
  });

  it("splits Japanese text with no spaces into pieces of at most 500 characters", () => {
    const text = "光合成".repeat(700);
    const chunks = chunkText(text);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(500);
    expect(chunks.join("")).toBe(text);
  });

  it("keeps the start time of each 500-character transcript piece", () => {
    const segments = Array.from({ length: 60 }, (_, i) => ({ text: "word ".repeat(10), start: i * 4 }));
    const chunks = chunkSegments(segments);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(500);
    expect(chunks[0]?.start).toBe(0);
    expect(chunks[1]?.start).toBe(40);
  });

  it("does not repeat words the live mic already reported", () => {
    expect(newSpeech("today we study", "today we study photosynthesis")).toBe("photosynthesis");
    expect(newSpeech("today we study", "Today we study")).toBe("");
    expect(newSpeech("today we study", "next topic")).toBe("next topic");
  });

  it("reads the video id from YouTube links", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://example.com")).toBeNull();
  });
});

import { captionSegments, parsePasted } from "@/lib/transcript";

describe("pasted transcript", () => {
  it("keeps the time marks of a transcript copied from YouTube", () => {
    const pieces = parsePasted("0:00\nthis is a three\n0:04\nsloppily written\n1:05:10\nthe end");
    expect(pieces[0]).toEqual({ text: "this is a three sloppily written the end", start: 0 });
    expect(parsePasted(`0:00 first ${"a".repeat(490)}\n1:05 second part`).map((p) => p.start)).toEqual([0, 65]);
  });

  it("splits plain text into pieces of at most 500 characters without timings", () => {
    const pieces = parsePasted("Hello class. ".repeat(100));
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((p) => p.start === -1 && p.text.length <= 500)).toBe(true);
  });
});

describe("YouTube caption file", () => {
  it("reads each line with its start time and skips empty ones", () => {
    const body = { events: [{ tStartMs: 1500, segs: [{ utf8: "hello " }, { utf8: "class" }] }, { tStartMs: 3000, segs: [{ utf8: "\n" }] }, { id: 1 }] };
    expect(captionSegments(body)).toEqual([{ text: "hello class", start: 1.5 }]);
  });
});
