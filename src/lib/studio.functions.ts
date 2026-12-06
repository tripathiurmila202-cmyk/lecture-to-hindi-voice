import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LANG_CODES, PREMIUM_VOICES, language } from "./languages";
import {
  dubPieceOf,
  dubText,
  prepare,
  savedTranslation,
  sha256,
  signedVideoUrl,
  translatePieceOf,
  type DubResult,
  type PrepareResult,
} from "./studio.server";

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

/** Gets the script of a YouTube video or a direct video link: from the shared cache, else from Supadata. */
export const prepareLink = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        source: z.discriminatedUnion("type", [
          z.object({ type: z.literal("youtube"), videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/) }),
          z.object({ type: z.literal("link"), url: z.string().url().startsWith("https://").max(1000) }),
        ]),
        apiKey,
        jobId,
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<PrepareResult> => {
    const { source } = data;
    if (source.type === "youtube") {
      const url = `https://www.youtube.com/watch?v=${source.videoId}`;
      return prepare(`yt:${source.videoId}`, async () => url, data.apiKey, data.jobId);
    }
    return prepare(`url:${await sha256(source.url)}`, async () => source.url, data.apiKey, data.jobId);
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
