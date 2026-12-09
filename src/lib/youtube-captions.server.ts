import { chunkSegments, type Segment } from "./chunking";
import { captionSegments } from "./transcript";

// Reads a YouTube video's own captions without any key. YouTube refuses this for some videos
// and some networks; the caller then falls back to Supadata or a pasted script.

const CLIENTS = [
  { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14)" },
  { clientName: "IOS", clientVersion: "20.10.4", deviceModel: "iPhone16,2", ua: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)" },
];

interface Track {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

export async function youtubeCaptions(videoId: string): Promise<{ pieces: Segment[]; lang: string } | null> {
  for (const { ua, ...client } of CLIENTS) {
    try {
      const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": ua },
        body: JSON.stringify({ context: { client: { ...client, hl: "en" } }, videoId }),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        console.error("YouTube captions refused", client.clientName, res.status);
        continue;
      }
      const body = (await res.json()) as {
        playabilityStatus?: { status?: string };
        captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: Track[] } };
      };
      const tracks = body.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      const track = tracks.find((t) => t.kind !== "asr" && t.baseUrl) ?? tracks.find((t) => t.baseUrl);
      if (!track?.baseUrl) {
        console.error("YouTube gave no captions", client.clientName, body.playabilityStatus?.status ?? "");
        continue;
      }
      const url = new URL(track.baseUrl);
      if (!url.hostname.endsWith("youtube.com")) continue;
      url.searchParams.set("fmt", "json3");
      const file = await fetch(url, { headers: { "user-agent": ua }, signal: AbortSignal.timeout(6000) });
      if (!file.ok) continue;
      const pieces = chunkSegments(captionSegments(await file.json()));
      if (pieces.length) return { pieces, lang: track.languageCode ?? "" };
    } catch (err) {
      console.error("YouTube captions failed", client.clientName, err instanceof Error ? err.message : err);
    }
  }
  return null;
}
