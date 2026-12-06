import { describe, expect, it } from "vitest";
import { joinWavs, pcmToWav } from "@/lib/wav";

describe("dubbed audio files", () => {
  it("joins the audio of every piece, in order, into one file", () => {
    const a = pcmToWav(new Uint8Array([1, 2, 3, 4]));
    const b = pcmToWav(new Uint8Array([5, 6]));
    const joined = joinWavs([a.buffer, b.buffer]);
    expect(Array.from(joined.subarray(44))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new DataView(joined.buffer).getUint32(40, true)).toBe(6);
    expect(new TextDecoder().decode(joined.subarray(0, 4))).toBe("RIFF");
  });
});
