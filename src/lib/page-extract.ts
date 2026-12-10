// Pure helpers for reading a public web page: which links are safe to fetch, where its
// video stream is, and its readable text. No network access here.

export const VIDEO_FILE = /\.(mp4|webm|mov|m4v|ogv)$/i;
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.watch|tiktok\.com|twitter\.com|x\.com)$/i;
const BLOCKED_HOST = /(^localhost$|\.(localhost|local|internal|lan|home|arpa|test|invalid)$)/i;
/** The longest page text kept: about 120 pieces. */
export const MAX_PAGE_TEXT = 60_000;
/** Shorter than this is a login wall or an empty shell, not something to read aloud. */
export const MIN_PAGE_TEXT = 200;

export interface PageInfo {
  /** The page's public video stream, when it names one. */
  video: string | null;
  title: string;
  image: string | null;
  text: string;
}

/** Returns the link when it is a public https address the server may fetch, else null. */
export function publicHttpsUrl(raw: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  const host = url.hostname;
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  // Machine addresses (numbers, IPv6, single-word names) can point inside a private network.
  if (!host.includes(".") || host.includes(":") || host.startsWith("[")) return null;
  if (/^[\d.]+$/.test(host) || /^0x/i.test(host) || BLOCKED_HOST.test(host)) return null;
  return url;
}

export function isSocialHost(host: string): boolean {
  return SOCIAL.test(host);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith("#")) {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  const value = m?.[1] ?? m?.[2] ?? m?.[3];
  return value === undefined ? null : decodeEntities(value).trim();
}

const DROP = /<(script|style|noscript|svg|template|iframe|nav|header|footer|aside|form|button|select)\b[\s\S]*?<\/\1\s*>/gi;

function plain(html: string): string {
  return decodeEntities(
    html
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)\s*>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function inner(html: string, tag: string): string {
  const m = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)</${tag}\\s*>`, "i"));
  return m?.[1] ?? "";
}

export function extractPage(html: string, base: string): PageInfo {
  const meta = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase();
    const content = attr(tag, "content");
    if (key && content && !meta.has(key)) meta.set(key, content);
  }

  const candidates: string[] = [];
  const type = meta.get("og:video:type");
  // An og:video of type text/html is an embedded player page, not a stream.
  if (!type || type.toLowerCase().startsWith("video/")) {
    for (const key of ["og:video:secure_url", "og:video:url", "og:video"]) {
      const v = meta.get(key);
      if (v) candidates.push(v);
    }
  }
  const stream = meta.get("twitter:player:stream");
  if (stream) candidates.push(stream);
  for (const tag of html.match(/<(video|source)\b[^>]*>/gi) ?? []) {
    const src = attr(tag, "src");
    if (!src) continue;
    const kind = attr(tag, "type") ?? "";
    if (/^<video/i.test(tag) || kind.toLowerCase().startsWith("video/") || VIDEO_FILE.test(src.split(/[?#]/)[0] ?? "")) {
      candidates.push(src);
    }
  }
  let video: string | null = null;
  for (const c of candidates) {
    const url = publicHttpsUrl(c, base);
    if (url) {
      video = url.href;
      break;
    }
  }

  const title = (meta.get("og:title") ?? plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  const image = publicHttpsUrl(meta.get("og:image:secure_url") ?? meta.get("og:image") ?? "", base)?.href ?? null;

  const body = (inner(html, "body") || html).replace(/<!--[\s\S]*?-->/g, " ").replace(DROP, " ");
  let text = "";
  for (const tag of ["article", "main"]) {
    text = plain(inner(body, tag));
    if (text.length >= MIN_PAGE_TEXT) break;
  }
  if (text.length < MIN_PAGE_TEXT) text = plain(body);
  return { video, title, image, text: text.slice(0, MAX_PAGE_TEXT) };
}
