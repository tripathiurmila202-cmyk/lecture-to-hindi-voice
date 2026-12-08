import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildFeed, type FeedItem } from "./feed";

// The gallery is read here with the admin client so visitors receive only what a card shows:
// never the owner's id, the file's storage path or any private item.

export async function publicFeed(q: string): Promise<FeedItem[]> {
  const { data: rows, error } = await supabaseAdmin
    .from("library_items")
    .select("id, user_id, kind, source, title, url, video_key, target_lang, is_public")
    .eq("is_public", true)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  const owners = [...new Set(rows.map((r) => r.user_id))];
  const profiles = owners.length
    ? ((await supabaseAdmin.from("profiles").select("id, display_name, avatar_url").in("id", owners)).data ?? [])
    : [];
  const entries = buildFeed(rows, profiles, q);

  const stored = [...new Set(entries.flatMap((e) => (e.photo && !e.photo.startsWith("http") ? [e.photo] : [])))];
  const links = new Map<string, string>();
  if (stored.length) {
    const { data } = await supabaseAdmin.storage.from("avatars").createSignedUrls(stored, 6 * 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
  }
  return entries.map(({ photo, ...card }) => ({
    ...card,
    creatorPhoto: photo ? (photo.startsWith("http") ? photo : (links.get(photo) ?? null)) : null,
  }));
}

/** Where a public uploaded video is stored; null when the item is private, not an upload or gone. */
export async function publicUploadPath(id: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("library_items")
    .select("storage_path")
    .eq("id", id)
    .eq("is_public", true)
    .eq("source", "upload")
    .maybeSingle();
  return data?.storage_path ?? null;
}
