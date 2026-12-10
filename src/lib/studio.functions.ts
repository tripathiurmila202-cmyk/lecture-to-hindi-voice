import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LANG_CODES, PREMIUM_VOICES, language } from "./languages";
import {
  dubPieceOf,
  dubText,
  prepare,
  preparePastedScript,
  savedTranslation,
  sha256,
  signedVideoUrl,
  translatePieceOf,
  type DubResult,
  type PrepareResult,
} from "./studio.server";
import { inspectLink, prepareWebLink } from "./web-link.server";
import { youtubeCaptions } from "./youtube-captions.server";
import { youtubeMeta } from "./youtube-meta.server";

const apiKey = z.string().min(1).max(300).optional();
const jobId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,100}$/)
  .optional();
const videoKey = z.string().min(4).max(200);
const lang = z.enum(LANG_CODES);
const voice = z.enum(PREMIUM_VOICES);
const idx = z.number().int().min(0).max(5000);
const UPLOAD_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;

const linkSource = z.discriminatedUnion("type", [
  z.object({ type: z.literal("youtube"), videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/) }),
  z.object({ type: z.literal("link"), url: z.string().url().startsWith("https://").max(1000) }),
]);

/**
 * Gets the script of a YouTube video, a video file link or any public page: from the shared cache,
 * else (YouTube) the video's own captions, else Supadata, else (pages) the page's readable text.
 */
export const prepareLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ source: linkSource, apiKey, jobId }).parse(d))
  .handler(async ({ data }): Promise<PrepareResult> => {
    const { source } = data;
    if (source.type === "youtube") {
      const url = `https://www.youtube.com/watch?v=${source.videoId}`;
      const [res, media] = await Promise.all([
        prepare(`yt:${source.videoId}`, async () => url, data.apiKey, data.jobId, () => youtubeCaptions(source.videoId)),
        data.jobId ? null : youtubeMeta(source.videoId),
      ]);
      return media && res.status !== "error" ? { ...res, media } : res;
    }
    return prepareWebLink(source.url, data.apiKey, data.jobId);
  });

/** Uses a script the visitor pasted, for a video whose words could not be read automatically. */
export const preparePasted = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ source: linkSource, text: z.string().trim().min(20).max(200_000) }).parse(d))
  .handler(async ({ data }): Promise<PrepareResult> => {
    const { source } = data;
    const base = source.type === "youtube" ? `yt:${source.videoId}` : `url:${await sha256(source.url)}`;
    const [res, media] = await Promise.all([
      preparePastedScript(base, data.text),
      source.type === "youtube" ? youtubeMeta(source.videoId) : inspectLink(source.url).then((info) => info.media),
    ]);
    return media && res.status !== "error" ? { ...res, media } : res;
  });

/** Gets the script of a file the signed-in user uploaded. */
export const prepareUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ path: z.string().regex(UPLOAD_PATH), apiKey, jobId }).parse(d))
  .handler(async ({ data, context }): Promise<PrepareResult> => {
    if (!data.path.startsWith(`${context.userId}/`)) return { status: "error", code: "none" };
    return prepare(`up:${data.path}`, () => signedVideoUrl(data.path), data.apiKey, data.jobId);
  });

export const loadTranslation = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ videoKey, lang }).parse(d))
  .handler(async ({ data }) => {
    try {
      return { pieces: await savedTranslation(data.videoKey, data.lang) };
    } catch (err) {
      console.error("loadTranslation failed", err);
      return { pieces: [] };
    }
  });

export type PieceResult = { text: string; error: null } | { text: null; error: "failed" };

export const translatePiece = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ videoKey, lang, idx }).parse(d))
  .handler(async ({ data }): Promise<PieceResult> => {
    try {
      const text = await translatePieceOf(data.videoKey, data.lang, data.idx);
      return text ? { text, error: null } : { text: null, error: "failed" };
    } catch (err) {
      console.error("translatePiece failed", err);
      return { text: null, error: "failed" };
    }
  });

const geminiKey = z.string().min(10).max(300).optional();

export const dubPiece = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ videoKey, lang, voice, idx, geminiKey }).parse(d))
  .handler(
    async ({ data }): Promise<DubResult> => dubPieceOf(data.videoKey, data.lang, data.voice, data.idx, data.geminiKey),
  );

/** A short sample of a premium voice; made once per voice and language, then shared. */
export const previewVoice = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ lang, voice, geminiKey }).parse(d))
  .handler(
    async ({ data }): Promise<DubResult> =>
      dubText("sample", data.lang, data.voice, 0, async () => language(data.lang).sample, data.geminiKey),
  );
