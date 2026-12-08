import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { FeedItem } from "./feed";
import { publicFeed, publicUploadPath } from "./feed.server";
import { prepare, signedVideoUrl, type PrepareResult } from "./studio.server";

const id = z.string().uuid();

/** The public gallery, open to everyone: only items their creators marked Public. */
export const getPublicFeed = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ q: z.string().max(100) }).parse(d))
  .handler(async ({ data }): Promise<FeedItem[]> => publicFeed(data.q));

/** A link to play a public uploaded video. */
export const openPublicUpload = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }): Promise<{ playUrl: string | null }> => {
    const path = await publicUploadPath(data.id);
    return { playUrl: path ? await signedVideoUrl(path) : null };
  });

/** The script of a public uploaded video. */
export const preparePublicUpload = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id,
        apiKey: z.string().min(1).max(300).optional(),
        jobId: z
          .string()
          .regex(/^[A-Za-z0-9_-]{1,100}$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<PrepareResult> => {
    const path = await publicUploadPath(data.id);
    if (!path) return { status: "error", code: "none" };
    return prepare(`up:${path}`, () => signedVideoUrl(path), data.apiKey, data.jobId);
  });
