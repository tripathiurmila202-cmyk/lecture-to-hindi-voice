import type { LinkMedia } from "./studio.server";

/**
 * A YouTube video's title, channel and thumbnail, read with the owner's YouTube Data API key.
 * The key lives only in the server's secrets; without it the app simply shows less detail.
 */
export async function youtubeMeta(videoId: string): Promise<LinkMedia | null> {
  const key = process.env["YOUTUBE_API_KEY"];
  if (!key) return null;
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${videoId}`, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      console.error("YouTube details refused", res.status);
      return null;
    }
    const body = (await res.json()) as {
      items?: { snippet?: { title?: string; channelTitle?: string; thumbnails?: Record<string, { url?: string } | undefined> } }[];
    };
    const snippet = body.items?.[0]?.snippet;
    if (!snippet?.title) return null;
    const thumbs = snippet.thumbnails ?? {};
    return {
      playUrl: null,
      title: snippet.title,
      channel: snippet.channelTitle ?? "",
      thumbnail: thumbs["medium"]?.url ?? thumbs["high"]?.url ?? thumbs["default"]?.url ?? null,
    };
  } catch (err) {
    console.error("YouTube details failed", err instanceof Error ? err.message : err);
    return null;
  }
}
