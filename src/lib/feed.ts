// The public gallery: which library items everyone may see, and how they are grouped and searched.

export interface FeedRow {
  id: string;
  user_id: string;
  kind: string;
  source: string;
  title: string;
  url: string | null;
  video_key: string;
  target_lang: string;
  is_public: boolean;
}

export interface FeedProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

interface FeedCard {
  /** Id of the public item; an uploaded video is played through it. */
  id: string;
  kind: "video" | "short";
  source: "youtube" | "link" | "upload";
  title: string;
  /** The link to play; null for an uploaded file. */
  url: string | null;
  thumb: string | null;
  creator: string;
  /** Languages this creator translated the video into. */
  langs: string[];
}

/** A gallery card before the creator's photo is turned into a link the browser can show. */
export interface FeedEntry extends FeedCard {
  photo: string | null;
}

/** What the browser receives. */
export interface FeedItem extends FeedCard {
  creatorPhoto: string | null;
}

/**
 * Builds the gallery from library rows (newest first): private rows are left out, one card per
 * creator and video with every translated language, searched by title or creator name.
 */
export function buildFeed(rows: FeedRow[], profiles: FeedProfile[], q: string, limit = 60): FeedEntry[] {
  const people = new Map(profiles.map((p) => [p.id, p]));
  const cards = new Map<string, FeedEntry>();
  for (const r of rows) {
    if (!r.is_public) continue;
    const key = `${r.user_id}|${r.video_key}`;
    const card = cards.get(key);
    if (card) {
      if (!card.langs.includes(r.target_lang)) card.langs.push(r.target_lang);
      continue;
    }
    const source = r.source === "upload" ? "upload" : r.source === "link" ? "link" : "youtube";
    const person = people.get(r.user_id);
    cards.set(key, {
      id: r.id,
      kind: r.kind === "short" ? "short" : "video",
      source,
      title: r.title,
      url: source === "upload" ? null : r.url,
      thumb: r.video_key.startsWith("yt:") ? `https://i.ytimg.com/vi/${r.video_key.slice(3, 14)}/hqdefault.jpg` : null,
      creator: person?.display_name.trim() ?? "",
      photo: person?.avatar_url ?? null,
      langs: [r.target_lang],
    });
  }
  const needle = q.trim().toLowerCase();
  const all = [...cards.values()];
  const found = needle
    ? all.filter((c) => c.title.toLowerCase().includes(needle) || c.creator.toLowerCase().includes(needle))
    : all;
  return found.slice(0, limit);
}
