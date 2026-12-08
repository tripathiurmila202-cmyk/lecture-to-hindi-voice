import { describe, expect, it } from "vitest";
import { buildFeed, type FeedRow } from "@/lib/feed";

const row = (over: Partial<FeedRow>): FeedRow => ({
  id: "1",
  user_id: "u1",
  kind: "video",
  source: "youtube",
  title: "Physics lecture",
  url: "https://www.youtube.com/watch?v=abcdefghijk",
  video_key: "yt:abcdefghijk",
  target_lang: "hi",
  is_public: true,
  ...over,
});
const profiles = [
  { id: "u1", display_name: "Asha", avatar_url: null },
  { id: "u2", display_name: "Ravi", avatar_url: null },
];

describe("public gallery", () => {
  it("never shows a private item", () => {
    const feed = buildFeed([row({ id: "a", is_public: false }), row({ id: "b", user_id: "u2" })], profiles, "");
    expect(feed.map((f) => f.id)).toEqual(["b"]);
  });

  it("shows the creator's name and every translated language on one card", () => {
    const feed = buildFeed([row({ id: "a" }), row({ id: "b", target_lang: "es" })], profiles, "");
    expect(feed).toHaveLength(1);
    expect(feed[0]?.creator).toBe("Asha");
    expect(feed[0]?.langs).toEqual(["hi", "es"]);
  });

  it("searches by video title and by creator name", () => {
    const rows = [row({ id: "a" }), row({ id: "b", user_id: "u2", title: "Chemistry basics", video_key: "yt:zzzzzzzzzzz" })];
    expect(buildFeed(rows, profiles, "chem").map((f) => f.id)).toEqual(["b"]);
    expect(buildFeed(rows, profiles, "ASHA").map((f) => f.id)).toEqual(["a"]);
    expect(buildFeed(rows, profiles, "biology")).toEqual([]);
  });

  it("does not give out the link of an uploaded file", () => {
    const feed = buildFeed([row({ source: "upload", url: "x", video_key: "up:u1/file.mp4" })], profiles, "");
    expect(feed[0]?.url).toBeNull();
  });
});
