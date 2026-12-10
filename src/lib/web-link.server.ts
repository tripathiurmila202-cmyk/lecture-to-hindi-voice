import { chunkText } from "./chunking";
import { MIN_PAGE_TEXT, VIDEO_FILE, extractPage, isSocialHost, publicHttpsUrl } from "./page-extract";
import { prepare, sha256, type LinkMedia, type PrepareResult } from "./studio.server";

// Opens any public https link on the server: a video file plays as it is, a page is searched
// for its public video stream (og:video and the like) and its readable text.

const MAX_HTML = 1_500_000;
const AGENT = "Mozilla/5.0 (compatible; VidyaVaniBot/1.0; educational translation)";

interface LinkInfo {
  media: LinkMedia;
  /** What to send for transcribing; null when the link has nothing to listen to. */
  transcribe: string | null;
  text: string;
}

async function readText(res: Response, limit: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  while (out.length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return out;
}

/** Fetches a public page, checking every redirect so it can never be steered to a private address. */
async function fetchPublic(start: URL): Promise<{ res: Response; url: URL } | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": AGENT, accept: "text/html,video/*;q=0.9,*/*;q=0.5", "accept-language": "en,hi;q=0.8" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status < 300 || res.status >= 400) return { res, url };
    const next = publicHttpsUrl(res.headers.get("location") ?? "", url.href);
    await res.body?.cancel().catch(() => undefined);
    if (!next) return null;
    url = next;
  }
  return null;
}

export async function inspectLink(raw: string): Promise<LinkInfo> {
  const empty: LinkMedia = { playUrl: null, title: "", channel: "", thumbnail: null };
  const start = publicHttpsUrl(raw);
  if (!start) return { media: empty, transcribe: null, text: "" };
  const social = isSocialHost(start.hostname);
  const name = decodeURIComponent(start.pathname.split("/").pop() ?? "").slice(0, 200);
  if (VIDEO_FILE.test(start.pathname)) {
    return { media: { ...empty, playUrl: start.href, title: name, channel: start.hostname }, transcribe: start.href, text: "" };
  }
  try {
    const got = await fetchPublic(start);
    if (got) {
      const { res, url } = got;
      const type = (res.headers.get("content-type") ?? "").toLowerCase();
      if (res.ok && /^(video|audio)\//.test(type)) {
        await res.body?.cancel().catch(() => undefined);
        return { media: { ...empty, playUrl: url.href, title: name, channel: url.hostname }, transcribe: url.href, text: "" };
      }
      if (res.ok && /^text\/plain/.test(type)) {
        const text = (await readText(res, MAX_HTML)).slice(0, 60_000);
        return { media: { ...empty, title: name, channel: url.hostname }, transcribe: null, text };
      }
      if (res.ok && /html/.test(type)) {
        const page = extractPage(await readText(res, MAX_HTML), url.href);
        return {
          media: { playUrl: page.video, title: page.title, channel: url.hostname, thumbnail: page.image },
          // Social sites are transcribed from the post's own address; other pages from their video stream.
          transcribe: social ? start.href : page.video,
          // What a social site shows a visitor who is not signed in is its login wall, not the post.
          text: social ? "" : page.text,
        };
      }
      await res.body?.cancel().catch(() => undefined);
      console.error("link refused", url.hostname, res.status);
    }
  } catch (err) {
    console.error("link could not be opened", start.hostname, err instanceof Error ? err.message : err);
  }
  return { media: { ...empty, channel: start.hostname }, transcribe: social ? start.href : null, text: "" };
}

/** The script of any web link: the shared cache, else its sound transcribed, else the page's own text. */
export async function prepareWebLink(url: string, apiKey: string | undefined, jobId: string | undefined): Promise<PrepareResult> {
  const videoKey = `url:${await sha256(url)}`;
  if (jobId) return prepare(videoKey, async () => null, apiKey, jobId);
  const info = await inspectLink(url);
  const pageText =
    info.text.length >= MIN_PAGE_TEXT
      ? async () => ({ pieces: chunkText(info.text).map((text) => ({ text, start: -1 })), lang: "" })
      : undefined;
  let res = await prepare(videoKey, async () => info.transcribe, apiKey, undefined, info.transcribe ? undefined : pageText);
  if (res.status === "error" && info.transcribe && pageText) {
    res = await prepare(videoKey, async () => null, undefined, undefined, pageText);
  }
  return res.status === "error" ? res : { ...res, media: info.media };
}
