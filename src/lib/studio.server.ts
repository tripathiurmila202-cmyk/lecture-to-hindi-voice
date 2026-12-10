import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { chunkSegments, chunkText } from "./chunking";
import { language, type LangCode } from "./languages";
import { parsePasted } from "./transcript";
import { translateTo } from "./translate.server";
import { pcmToWav } from "./wav";

// The shared cache (scripts, translations, generated audio) is read and written only here,
// with the admin client, so visitors can never browse or overwrite it.

export interface Piece {
  text: string;
  /** Seconds into the video; -1 when the script has no timings. */
  start: number;
}

/** What the studio shows for a link: where its video plays from (null: none), and its details. */
export interface LinkMedia {
  playUrl: string | null;
  title: string;
  /** The channel, or the website the link is on. */
  channel: string;
  thumbnail: string | null;
}

export type PrepareResult =
  | { status: "ready"; videoKey: string; pieces: Piece[]; cached: boolean; media?: LinkMedia }
  | { status: "pending"; jobId: string; media?: LinkMedia }
  | { status: "error"; code: "key" | "needKey" | "limit" | "none" | "failed" };

const SUPADATA = "https://api.supadata.ai/v1/transcript";

export async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function readPieces(body: Record<string, unknown>): Piece[] {
  const content = body["content"];
  if (typeof content === "string") return chunkText(content).map((text) => ({ text, start: -1 }));
  if (!Array.isArray(content)) return [];
  const segments = content.flatMap((c: unknown) => {
    if (!c || typeof c !== "object") return [];
    const item = c as Record<string, unknown>;
    const text = typeof item["text"] === "string" ? item["text"] : "";
    const offset = typeof item["offset"] === "number" ? item["offset"] : 0;
    return text.trim() ? [{ text, start: offset / 1000 }] : [];
  });
  return chunkSegments(segments);
}

async function readTranscript(videoKey: string): Promise<Piece[] | null> {
  const { data, error } = await supabaseAdmin
    .from("transcripts")
    .select("pieces")
    .eq("video_key", videoKey)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? (data.pieces as unknown as Piece[]) : null;
}

async function saveTranscript(videoKey: string, pieces: Piece[], lang: string): Promise<void> {
  const { error } = await supabaseAdmin.from("transcripts").upsert(
    { video_key: videoKey, source_lang: lang, timed: pieces[0]?.start !== -1, pieces: pieces as never },
    { onConflict: "video_key", ignoreDuplicates: true },
  );
  if (error) console.error("saving transcript failed", error.message);
}

/**
 * Returns the script for a video: the saved one, else one read without a key (`free`),
 * else from Supadata with the visitor's optional key or the owner's hidden one. Whatever is found is saved for everyone.
 */
export async function prepare(
  videoKey: string,
  mediaUrl: () => Promise<string | null>,
  apiKey: string | undefined,
  jobId: string | undefined,
  free?: () => Promise<{ pieces: Piece[]; lang: string } | null>,
): Promise<PrepareResult> {
  try {
    const cached = await readTranscript(videoKey);
    if (cached) return { status: "ready", videoKey, pieces: cached, cached: true };
    if (free && !jobId) {
      const found = await free();
      if (found?.pieces.length) {
        await saveTranscript(videoKey, found.pieces, found.lang);
        return { status: "ready", videoKey, pieces: found.pieces, cached: false };
      }
    }
    // The visitor's own key comes first; otherwise the owner's key, which never leaves the server.
    const ownerKey = apiKey ? undefined : process.env["SUPADATA_API_KEY"];
    const key = apiKey ?? ownerKey;
    if (!key) return { status: "error", code: "needKey" };

    let target = `${SUPADATA}/${jobId ?? ""}`;
    if (!jobId) {
      const url = await mediaUrl();
      if (!url) return { status: "error", code: "none" };
      target = `${SUPADATA}?url=${encodeURIComponent(url)}&text=false&mode=auto`;
    }
    const res = await fetch(target, { headers: { "x-api-key": key }, signal: AbortSignal.timeout(25_000) });
    if ([401, 402, 403, 429].includes(res.status)) {
      // A problem with the owner's key is not the visitor's to fix: they get the paste box instead.
      if (ownerKey) {
        console.error("owner Supadata key refused", res.status);
        return { status: "error", code: "needKey" };
      }
      return { status: "error", code: res.status === 401 || res.status === 403 ? "key" : "limit" };
    }
    if (res.status === 404 || res.status === 206) return { status: "error", code: "none" };
    if (!res.ok) {
      console.error("Supadata error", res.status, (await res.text()).slice(0, 300));
      return { status: "error", code: "failed" };
    }
    const body = (await res.json()) as Record<string, unknown>;
    if (!jobId && typeof body["jobId"] === "string") return { status: "pending", jobId: body["jobId"] };
    if (jobId) {
      if (body["status"] === "failed") return { status: "error", code: "none" };
      if (body["status"] !== "completed") return { status: "pending", jobId };
    }
    const pieces = readPieces(body);
    if (!pieces.length) return { status: "error", code: "none" };
    await saveTranscript(videoKey, pieces, typeof body["lang"] === "string" ? body["lang"] : "");
    return { status: "ready", videoKey, pieces, cached: false };
  } catch (err) {
    console.error("prepare failed", err);
    return { status: "error", code: "failed" };
  }
}

/**
 * Saves a script the visitor pasted for a video. Its key includes a fingerprint of the pasted
 * words, so a pasted script can never replace the script other people get for that video.
 */
export async function preparePastedScript(baseKey: string, text: string): Promise<PrepareResult> {
  try {
    const pieces = parsePasted(text);
    if (!pieces.length) return { status: "error", code: "none" };
    const videoKey = `${baseKey}:p:${await sha256(JSON.stringify(pieces))}`;
    const cached = await readTranscript(videoKey);
    if (cached) return { status: "ready", videoKey, pieces: cached, cached: true };
    await saveTranscript(videoKey, pieces, "");
    return { status: "ready", videoKey, pieces, cached: false };
  } catch (err) {
    console.error("preparePastedScript failed", err);
    return { status: "error", code: "failed" };
  }
}

export async function signedVideoUrl(path: string): Promise<string | null> {
  const { data } = await supabaseAdmin.storage.from("videos").createSignedUrl(path, 6 * 3600);
  return data?.signedUrl ?? null;
}

/** Every piece already translated for this video and language. */
export async function savedTranslation(videoKey: string, lang: LangCode): Promise<{ idx: number; text: string }[]> {
  const { data, error } = await supabaseAdmin
    .from("translation_pieces")
    .select("idx, text")
    .eq("video_key", videoKey)
    .eq("target_lang", lang)
    .order("idx")
    .limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

async function savedPiece(videoKey: string, lang: LangCode, idx: number): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("translation_pieces")
    .select("text")
    .eq("video_key", videoKey)
    .eq("target_lang", lang)
    .eq("idx", idx)
    .maybeSingle();
  return data?.text ?? null;
}

/** Translates one piece of a saved script, unless it was translated before, and saves it for everyone. */
export async function translatePieceOf(videoKey: string, lang: LangCode, idx: number): Promise<string | null> {
  const existing = await savedPiece(videoKey, lang, idx);
  if (existing !== null) return existing;
  const source = (await readTranscript(videoKey))?.[idx]?.text;
  if (!source) return null;
  const text = await translateTo(source, language(lang).name);
  const { error } = await supabaseAdmin
    .from("translation_pieces")
    .upsert({ video_key: videoKey, target_lang: lang, idx, text }, { onConflict: "video_key,target_lang,idx", ignoreDuplicates: true });
  if (error) console.error("saving translation failed", error.message);
  return text;
}

export type DubResult = { url: string; error: null } | { url: null; error: "needKey" | "key" | "limit" | "missing" | "failed" };

const TTS_MODELS = ["gemini-2.5-flash-preview-tts", "gemini-2.5-flash-tts"];

async function geminiSpeech(text: string, voice: string, geminiKey: string): Promise<Uint8Array | NonNullable<DubResult["error"]>> {
  for (const model of TTS_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      }),
    });
    if (res.status === 404) continue;
    if (res.status === 429) return "limit";
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      const detail = (await res.text()).slice(0, 300);
      console.error("Gemini voice rejected", res.status, detail);
      return /api.?key|permission|unauth/i.test(detail) ? "key" : "failed";
    }
    if (!res.ok) {
      console.error("Gemini voice failed", res.status, (await res.text()).slice(0, 300));
      return "failed";
    }
    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
    };
    const b64 = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!b64) return "failed";
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  }
  return "failed";
}

/**
 * Returns a playable link to the premium voice audio for a text, making it with the visitor's
 * Gemini key only when nobody has generated it before. The key is used for this call and never kept.
 */
export async function dubText(
  cacheKey: string,
  lang: LangCode,
  voice: string,
  idx: number,
  text: () => Promise<string | null>,
  geminiKey: string | undefined,
): Promise<DubResult> {
  try {
    const where = { video_key: cacheKey, target_lang: lang, voice, idx };
    const { data: hit } = await supabaseAdmin.from("dub_audio").select("storage_path").match(where).maybeSingle();
    let path = hit?.storage_path;
    if (!path) {
      if (!geminiKey) return { url: null, error: "needKey" };
      const words = await text();
      if (!words) return { url: null, error: "missing" };
      const pcm = await geminiSpeech(words, voice, geminiKey);
      if (typeof pcm === "string") return { url: null, error: pcm };
      path = `${await sha256(cacheKey)}/${lang}/${voice}/${idx}.wav`;
      const up = await supabaseAdmin.storage
        .from("dubs")
        .upload(path, pcmToWav(pcm), { contentType: "audio/wav", upsert: true });
      if (up.error) throw new Error(up.error.message);
      await supabaseAdmin.from("dub_audio").upsert({ ...where, storage_path: path }, { ignoreDuplicates: true });
    }
    const { data } = await supabaseAdmin.storage.from("dubs").createSignedUrl(path, 6 * 3600);
    return data?.signedUrl ? { url: data.signedUrl, error: null } : { url: null, error: "failed" };
  } catch (err) {
    console.error("dubText failed", err);
    return { url: null, error: "failed" };
  }
}

export function dubPieceOf(videoKey: string, lang: LangCode, voice: string, idx: number, geminiKey?: string) {
  return dubText(videoKey, lang, voice, idx, () => savedPiece(videoKey, lang, idx), geminiKey);
}
