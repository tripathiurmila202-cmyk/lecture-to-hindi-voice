import { streamResponse } from "@lovable.dev/ai-gateway";

const INSTRUCTIONS =
  "You translate lecture transcripts for Indian students. Translate the text (usually English or Japanese) " +
  "into clear, natural spoken Hindi written in Devanagari, as a teacher would say it aloud. Keep technical terms, " +
  "names and formulas understandable; write numbers so they read well aloud. The text may start or end mid-sentence: " +
  "translate exactly what is given. Output only the Hindi translation, with no notes, quotes or headings.";

export async function translateToHindi(text: string): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions: INSTRUCTIONS,
    input: text,
    reasoning: { effort: "low" },
  });
  let out = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") out += event.delta;
  }
  return out.trim();
}

/** Translates one piece of a video's script into the named language, written to be read aloud. */
export async function translateTo(text: string, languageName: string): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions:
      `You translate video and lecture transcripts for dubbing. Translate the text into clear, natural spoken ${languageName} ` +
      "in its usual script, as a teacher would say it aloud. Keep technical terms, names and formulas understandable; " +
      "write numbers so they read well aloud. The text may start or end mid-sentence: translate exactly what is given. " +
      `If the text is already in ${languageName}, return it tidied up. Output only the translation, with no notes, quotes or headings.`,
    input: text,
    reasoning: { effort: "low" },
  });
  let out = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") out += event.delta;
  }
  return out.trim();
}
